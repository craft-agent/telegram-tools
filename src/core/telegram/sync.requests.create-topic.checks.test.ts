import { MtPeerNotFoundError } from "@mtcute/core"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import { floodWait } from "./login.testing"
import { CHANNEL } from "./mirror.testing"
import { failureOf } from "./service.testing"
import { TITLE, botTopicCreated, createTopic, forumTopicCreated, topicRequestsOf } from "./sync-create-topic.testing"
import { BOT_FORUM, FORUM, KEPT, PLAIN, UNLISTED } from "./sync-requests.testing"
import { LEFT_GROUP, MUTED_CHAT, seedSendChats } from "./sync-send.testing"
import { syncFixture, type SyncFixture } from "./sync.testing"

let fixture: SyncFixture

beforeAll(async () => {
  fixture = syncFixture()
  seedSendChats(fixture)
  await fixture.running()
})

afterAll(() => fixture.close())

beforeEach(() => {
  fixture.client.calls.length = 0
  fixture.client.setTopicAnswer((call) => (call.request.titleMissing ? botTopicCreated(call) : forumTopicCreated(call)))
})

const refused = (params: Record<string, unknown>) => failureOf(createTopic(fixture, { title: TITLE, ...params }))

/** The refusal leaves no trace at Telegram: the peer is not even resolved. */
const nothingAsked = () => {
  expect(topicRequestsOf(fixture)).toEqual([])
  expect(fixture.client.argsOf("resolvePeer")).toEqual([])
}

describe("a chat the mirror shows cannot have a topic created", () => {
  test("a chat it does not list is not found", async () => {
    expect(await refused({ chat: UNLISTED })).toMatchObject({ code: "not_found" })
    nothingAsked()
  })

  test("a channel is not found while channels are off", async () => {
    expect(await refused({ chat: CHANNEL })).toMatchObject({ code: "not_found" })
    nothingAsked()
  })

  test("a chat the account left is forbidden, and the answer says nothing was created", async () => {
    expect(await refused({ chat: LEFT_GROUP })).toMatchObject({
      code: "forbidden",
      message: "You are no longer in this chat; nothing was created.",
    })
    nothingAsked()
  })

  test("a chat the account is known not to be able to write in is forbidden", async () => {
    expect(await refused({ chat: MUTED_CHAT })).toMatchObject({
      code: "forbidden",
      message: "You cannot write in this chat; nothing was created.",
    })
    nothingAsked()
  })

  test("a chat without topics is invalid, whether a supergroup or a private chat", async () => {
    for (const chat of [PLAIN, KEPT]) {
      expect(await refused({ chat })).toMatchObject({
        code: "invalid_argument",
        message: "This chat has no topics; nothing was created.",
      })
    }
    nothingAsked()
  })
})

describe("a topic without a title", () => {
  test("is refused in a supergroup", async () => {
    expect(await failureOf(createTopic(fixture, { chat: FORUM }))).toMatchObject({
      code: "invalid_argument",
      message: "A topic here needs a title; nothing was created.",
    })
    nothingAsked()
  })

  test("is created in a bot's chat", async () => {
    expect(await createTopic(fixture, { chat: BOT_FORUM })).toMatchObject({ topic: expect.any(Number) })
    expect(topicRequestsOf(fixture)).toHaveLength(1)
  })
})

describe("a chat Telegram cannot give", () => {
  test("is not found when its peer is unknown, and nothing is asked", async () => {
    fixture.client.fail("resolvePeer", new MtPeerNotFoundError("peer not cached"))

    expect(await refused({ chat: FORUM })).toMatchObject({ code: "not_found" })
    expect(topicRequestsOf(fixture)).toEqual([])
  })

  test("is refused as Telegram refuses a read when resolving it fails, with nothing asked", async () => {
    fixture.client.fail("resolvePeer", floodWait(42))

    expect(await refused({ chat: FORUM })).toMatchObject({
      code: "upstream_error",
      message: "Telegram is limiting requests from this account; try again in 42 seconds.",
    })
    expect(topicRequestsOf(fixture)).toEqual([])
  })
})
