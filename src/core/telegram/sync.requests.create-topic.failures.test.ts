import { Long, tl } from "@mtcute/core"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { rpcError } from "./login.testing"
import { rowsOf } from "./mirror.testing"
import { UNCERTAIN_ADVICE } from "./service-errors"
import { failureOf } from "./service.testing"
import { answered, type FakeTopicScript } from "./sync-client-send.testing"
import { TITLE, createTopic, forumTopicCreated, topicRequestsOf } from "./sync-create-topic.testing"
import { FORUM } from "./sync-requests.testing"
import { seedSendChats, shortSent } from "./sync-send.testing"
import { syncFixture, type SyncFixture } from "./sync.testing"

let fixture: SyncFixture
let outcome: Awaited<ReturnType<SyncFixture["running"]>>["outcome"]

beforeEach(async () => {
  fixture = syncFixture()
  seedSendChats(fixture, { mirrorForum: true })
  outcome = (await fixture.running()).outcome
})

afterEach(() => fixture.close())

/** An answer that comes after the connection dropped and came back, as a reconnect during the call shows. */
const afterReconnect =
  (error: Error): FakeTopicScript =>
  () => {
    fixture.client.drop()
    fixture.client.regain()
    return error
  }

const failure = () => failureOf(createTopic(fixture, { chat: FORUM, title: TITLE }))

const topicCount = () =>
  fixture.mirror((mirror) => rowsOf(mirror, "SELECT COUNT(*) AS n FROM topics WHERE chat = ?", FORUM)[0]?.n)

/** What the words of a send would say in a creation's error: a message, or sending. */
const SEND_TALK = /message|\bsen[dt]/i

/** What a response that names no topic of ours answers with. */
const UNNAMED = `The topic may have been created (Telegram's answer did not name the topic). ${UNCERTAIN_ADVICE}`

const REFUSALS: [string, tl.RpcError, string, string][] = [
  [
    "a bot that lets no user create topics",
    answered(403, "BOT_FORUM_CREATE_FORBIDDEN"),
    "forbidden",
    "Telegram does not let this account create topics here (BOT_FORUM_CREATE_FORBIDDEN); nothing was created.",
  ],
  [
    "a group that keeps topics to its admins",
    answered(403, "CHAT_ADMIN_REQUIRED"),
    "forbidden",
    "Telegram does not let this account create topics here (CHAT_ADMIN_REQUIRED); nothing was created.",
  ],
  [
    "a title Telegram finds empty",
    answered(400, "TOPIC_TITLE_EMPTY"),
    "invalid_argument",
    "Telegram refused the title (TOPIC_TITLE_EMPTY); nothing was created.",
  ],
  [
    "a flood wait",
    answered(420, "FLOOD_WAIT_30"),
    "rate_limited",
    "Telegram is limiting this account; nothing was created. Try again in 30 seconds.",
  ],
  [
    "a chat that is gone",
    answered(400, "PEER_ID_INVALID"),
    "not_found",
    "Telegram has no such chat (PEER_ID_INVALID); nothing was created.",
  ],
  [
    "a refusal of another name",
    answered(400, "SOMETHING_NEW"),
    "upstream_error",
    "Telegram refused to create the topic (SOMETHING_NEW); nothing was created.",
  ],
]

describe("a creation Telegram refuses", () => {
  const before = 2
  for (const [name, error, code, message] of REFUSALS) {
    test(`${name} is ${code} with nothing created, in a creation's words, and the call is not repeated`, async () => {
      fixture.client.setTopicAnswer(error)

      const refused = await failure()

      expect(refused).toMatchObject({ code, message })
      expect(refused.message).not.toMatch(SEND_TALK)
      expect(topicRequestsOf(fixture)).toHaveLength(1)
      expect(fixture.pauses).toEqual([])
      expect(topicCount()).toBe(before)
    })
  }

  test("a refusal's own message text never reaches the answer", async () => {
    const error = answered(403, "BOT_FORUM_CREATE_FORBIDDEN")
    error.message = "BOT_FORUM_CREATE_FORBIDDEN: a private note +15550100123"
    fixture.client.setTopicAnswer(error)

    expect((await failure()).message).not.toContain("private")
  })
})

describe("a creation whose connection came back during the call", () => {
  for (const [name, error] of REFUSALS) {
    test(`is uncertain even for ${name}`, async () => {
      fixture.client.setTopicAnswer(afterReconnect(error))

      const refused = await failure()

      expect(refused).toMatchObject({ code: "uncertain" })
      expect(refused.message).toBe(
        `The topic may have been created (the connection came back while Telegram was answering ${error.text}). ${UNCERTAIN_ADVICE}`,
      )
      expect(refused.message).not.toMatch(SEND_TALK)
      expect(topicRequestsOf(fixture)).toHaveLength(1)
    })
  }

  test("is judged by the states of its own call only: the next refusal stands again", async () => {
    fixture.client.setTopicAnswer(afterReconnect(answered(403, "BOT_FORUM_CREATE_FORBIDDEN")))
    await failure()

    fixture.client.setTopicAnswer(answered(403, "BOT_FORUM_CREATE_FORBIDDEN"))

    expect(await failure()).toMatchObject({ code: "forbidden" })
  })
})

describe("a creation that may have gone out", () => {
  const others: [string, Error, string][] = [
    ["mtcute's own timeout", answered(400, "TIMEOUT"), "Telegram answered TIMEOUT"],
    ["a server error", answered(500, "INTERNAL"), "Telegram answered INTERNAL"],
    ["an error that is not Telegram's", new Error("socket to +15550100123 broke"), "the connection to Telegram failed"],
  ]
  for (const [name, error, reason] of others) {
    test(`${name} is uncertain, in a creation's words, with the advice to check the chat`, async () => {
      fixture.client.setTopicAnswer(error)

      const refused = await failure()

      expect(refused).toMatchObject({
        code: "uncertain",
        message: `The topic may have been created (${reason}). ${UNCERTAIN_ADVICE}`,
      })
      expect(refused.message).not.toMatch(SEND_TALK)
      expect(topicRequestsOf(fixture)).toHaveLength(1)
    })
  }

  test("a session that ended is uncertain and ends the service", async () => {
    fixture.client.setTopicAnswer(answered(401, "SESSION_REVOKED"))

    expect(await failure()).toMatchObject({
      code: "uncertain",
      message: `The topic may have been created (Telegram ended the session). ${UNCERTAIN_ADVICE}`,
    })
    expect(await outcome).toMatchObject({ status: "logged out" })
  })

  test("a response without the message of our random id is uncertain, and stores nothing", async () => {
    fixture.client.setTopicAnswer((call) => {
      const response = forumTopicCreated(call)
      const updates = response.updates.map((update) =>
        update._ === "updateMessageID" ? { ...update, randomId: Long.fromString("42") } : update,
      )
      return { ...response, updates }
    })

    expect(await failure()).toMatchObject({ code: "uncertain", message: UNNAMED })
    expect(topicCount()).toBe(2)
  })

  test("a response of another kind is uncertain", async () => {
    for (const answer of [{ _: "updatesTooLong" } as const, shortSent(51)]) {
      fixture.client.setTopicAnswer(answer)

      expect(await failure()).toMatchObject({ code: "uncertain", message: UNNAMED })
    }
    expect(topicCount()).toBe(2)
  })

  test("never puts the title, the chat or the random id in the log", async () => {
    fixture.client.setTopicAnswer(rpcError(400, "TIMEOUT"))
    await failure()
    const randomId = topicRequestsOf(fixture)[0]!.request.randomId.toString()

    const log = fixture.logs.join("\n")
    expect(log).toContain("create topic failed: TIMEOUT")
    for (const secret of [TITLE, FORUM, randomId]) expect(log).not.toContain(secret)
  })
})
