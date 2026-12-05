import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { upsertTopics } from "./ingest-chats"
import { rowsOf } from "./mirror.testing"
import { answered } from "./sync-client-send.testing"
import { TITLE, createTopic, topicRequestsOf } from "./sync-create-topic.testing"
import { BOT_FORUM, FORUM } from "./sync-requests.testing"
import { seedSendChats } from "./sync-send.testing"
import { START_MS, syncFixture, type SyncFixture } from "./sync.testing"

let fixture: SyncFixture

beforeEach(() => {
  fixture = syncFixture()
  seedSendChats(fixture, { mirrorForum: true })
})

afterEach(() => fixture.close())

/** Starts the service and makes every creation answer `RANDOM_ID_DUPLICATE`. */
async function begin(): Promise<void> {
  await fixture.running()
  fixture.client.setTopicAnswer(answered(400, "RANDOM_ID_DUPLICATE"))
}

/** Stores a topic as an earlier delivery would have left it, `agoMs` before the fake clock. */
function seedTopic(chat: string, id: number, title: string | undefined, agoMs = 10_000): void {
  fixture.seed((mirror) => upsertTopics(mirror, [{ chat, id, title: title ?? null }], START_MS - agoMs))
}

const storedTopics = () =>
  fixture.mirror((mirror) => rowsOf(mirror, "SELECT id FROM topics ORDER BY chat, id").map((r) => r.id))

describe("RANDOM_ID_DUPLICATE", () => {
  test("is a topic that was created, with the id of the one topic the mirror has with this title", async () => {
    seedTopic(FORUM, 40, TITLE)
    seedTopic(FORUM, 41, "Something else")
    await begin()

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ topic: 40, duplicate: true })
    expect(topicRequestsOf(fixture)).toHaveLength(1)
  })

  test("has no topic when the mirror has none with this title", async () => {
    await begin()

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ duplicate: true })
  })

  test("has no topic when the mirror has two with this title", async () => {
    seedTopic(FORUM, 40, TITLE)
    seedTopic(FORUM, 41, TITLE)
    await begin()

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ duplicate: true })
  })

  test("has no topic for one last written more than a minute before the call began", async () => {
    seedTopic(FORUM, 40, TITLE, 61_000)
    await begin()

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ duplicate: true })
  })

  test("takes a topic written just within the minute", async () => {
    seedTopic(FORUM, 40, TITLE, 60_000)
    await begin()

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ topic: 40, duplicate: true })
  })

  test("does not take a topic of another chat", async () => {
    seedTopic(BOT_FORUM, 40, TITLE)
    await begin()

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ duplicate: true })
  })

  test("for a bot's topic without a title takes the one topic the mirror has with no title", async () => {
    seedTopic(BOT_FORUM, 40, undefined)
    seedTopic(BOT_FORUM, 41, TITLE)
    await begin()

    expect(await createTopic(fixture, { chat: BOT_FORUM })).toEqual({ topic: 40, duplicate: true })
  })

  test("stores nothing and tells mtcute's update state nothing", async () => {
    seedTopic(FORUM, 40, TITLE)
    await begin()
    const before = storedTopics()

    await createTopic(fixture, { chat: FORUM, title: TITLE })

    expect(storedTopics()).toEqual(before)
    expect(fixture.client.handled).toEqual([])
  })

  test("stands after a reconnect, since it is the answer a repeated delivery earns", async () => {
    seedTopic(FORUM, 40, TITLE)
    await begin()
    fixture.client.setTopicAnswer(() => {
      fixture.client.drop()
      fixture.client.regain()
      return answered(400, "RANDOM_ID_DUPLICATE")
    })

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ topic: 40, duplicate: true })
  })

  test("still answers when the mirror cannot be searched, without a topic, and logs it", async () => {
    await begin()
    fixture.seed((mirror) => mirror.exec("ALTER TABLE topics RENAME COLUMN updated TO touched"))

    expect(await createTopic(fixture, { chat: FORUM, title: TITLE })).toEqual({ duplicate: true })
    expect(fixture.logs.some((line) => line.startsWith("create topic: the mirror could not be searched"))).toBe(true)
  })
})
