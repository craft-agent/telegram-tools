import { Long } from "@mtcute/core"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { FAKE_IDS } from "./fake-telegram.testing"
import { chatRow, messageRow, rowsOf } from "./mirror.testing"
import { IMPLICIT_TOPIC_TITLE } from "./service-requests"
import {
  NEW_TOPIC,
  TITLE,
  botTopicCreated,
  createTopic,
  forumTopicCreated,
  topicRequestsOf,
} from "./sync-create-topic.testing"
import { BOT_FORUM, FORUM } from "./sync-requests.testing"
import { SENT_MS, seedSendChats } from "./sync-send.testing"
import { syncFixture, type SyncFixture } from "./sync.testing"

let fixture: SyncFixture

beforeEach(async () => {
  fixture = syncFixture()
  seedSendChats(fixture, { mirrorForum: true })
  await fixture.running()
})

afterEach(() => fixture.close())

const topicRow = (chat: string, id: number) =>
  fixture.mirror((mirror) => rowsOf(mirror, "SELECT * FROM topics WHERE chat = ? AND id = ?", chat, id)[0])
const row = (chat: string, id: number) => fixture.mirror((mirror) => messageRow(mirror, chat, id))

describe("a topic created in a supergroup", () => {
  beforeEach(() => fixture.client.setTopicAnswer((call) => forumTopicCreated(call)))

  test("is one call with a title, a random id, retries and sleeps off", async () => {
    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ topic: NEW_TOPIC })

    const [only, ...rest] = topicRequestsOf(fixture)
    expect(rest).toEqual([])
    expect(only?.options).toMatchObject({ maxRetryCount: 0, floodSleepThreshold: 0 })
    expect(only?.options.abortSignal).toBeInstanceOf(AbortSignal)
    expect(only?.request).toEqual({
      _: "messages.createForumTopic",
      peer: { _: "inputPeerChannel", channelId: FAKE_IDS.supergroup, accessHash: expect.anything() },
      title: TITLE,
      randomId: expect.any(Long),
    })
  })

  test("is recorded as a topic with its title, and its service message as the user's own", async () => {
    await createTopic(fixture, { chat: FORUM, title: TITLE })

    expect(topicRow(FORUM, NEW_TOPIC)).toMatchObject({ title: TITLE, closed: 0 })
    expect(row(FORUM, NEW_TOPIC)).toMatchObject({ kind: "service", from_me: 1, ts: SENT_MS })
    expect(JSON.parse(String(row(FORUM, NEW_TOPIC)?.action))).toEqual({ type: "topic_created", title: TITLE })
  })

  test("tells mtcute's update state of the answer", async () => {
    await createTopic(fixture, { chat: FORUM, title: TITLE })

    expect(fixture.client.handled).toHaveLength(1)
    expect(fixture.client.handled[0]).toMatchObject({ update: { _: "updates" }, noDispatch: true })
  })

  test("uses a fresh random id for each creation, and one call for each", async () => {
    await createTopic(fixture, { chat: FORUM, title: TITLE })
    await createTopic(fixture, { chat: FORUM, title: TITLE })

    const [first, second] = topicRequestsOf(fixture)
    expect(topicRequestsOf(fixture)).toHaveLength(2)
    expect(first?.request.randomId.eq(second!.request.randomId)).toBe(false)
  })

  test("takes the topic from the message the answer names, not from any other new message", async () => {
    fixture.client.setTopicAnswer((call) => forumTopicCreated(call, 81))

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ topic: 81 })
    expect(topicRow(FORUM, 81)).toMatchObject({ title: TITLE })
  })
})

describe("a topic created in a bot's chat", () => {
  beforeEach(() => fixture.client.setTopicAnswer((call) => botTopicCreated(call)))

  test("without a title is asked as missing, with the title the apps show", async () => {
    expect(await createTopic(fixture, { chat: BOT_FORUM })).toEqual({ topic: NEW_TOPIC })

    expect(topicRequestsOf(fixture)[0]?.request).toEqual({
      _: "messages.createForumTopic",
      peer: { _: "inputPeerUser", userId: Number(BOT_FORUM), accessHash: expect.anything() },
      title: IMPLICIT_TOPIC_TITLE,
      randomId: expect.any(Long),
      titleMissing: true,
    })
  })

  test("without a title is recorded as a topic with no title", async () => {
    await createTopic(fixture, { chat: BOT_FORUM })

    expect(topicRow(BOT_FORUM, NEW_TOPIC)).toMatchObject({ title: null, closed: 0 })
    expect(row(BOT_FORUM, NEW_TOPIC)).toMatchObject({ kind: "service", from_me: 1 })
    expect(JSON.parse(String(row(BOT_FORUM, NEW_TOPIC)?.action))).toEqual({ type: "topic_created" })
    expect(fixture.mirror((mirror) => chatRow(mirror, BOT_FORUM))).toMatchObject({ forum: 1 })
  })

  test("with a title is asked with it and not as missing", async () => {
    await createTopic(fixture, { chat: BOT_FORUM, title: TITLE })

    const { request } = topicRequestsOf(fixture)[0]!
    expect(request).toMatchObject({ title: TITLE })
    expect(request).not.toHaveProperty("titleMissing")
    expect(topicRow(BOT_FORUM, NEW_TOPIC)).toMatchObject({ title: TITLE })
  })
})

describe("a mirror that cannot be written", () => {
  test("does not turn the creation that went out into a failure, and then stops the service", async () => {
    const other = syncFixture()
    seedSendChats(other, { mirrorForum: true })
    const { outcome } = await other.running()
    other.client.setTopicAnswer((call) => forumTopicCreated(call))
    other.seed((mirror) =>
      mirror.exec("CREATE TRIGGER refuse BEFORE INSERT ON topics BEGIN SELECT RAISE(ABORT, 'no'); END"),
    )

    try {
      expect(await createTopic(other, { chat: FORUM, title: TITLE })).toEqual({ topic: NEW_TOPIC })
      expect(await outcome).toMatchObject({ exitCode: 1, status: "failed" })
      expect(topicRequestsOf(other)).toHaveLength(1)
    } finally {
      await other.close()
    }
  })
})
