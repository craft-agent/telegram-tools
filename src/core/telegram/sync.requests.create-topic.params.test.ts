import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { failureOf } from "./service.testing"
import { TOPIC_TITLE_MAX_UNITS } from "./service-requests"
import { NEW_TOPIC, TITLE, createTopic, forumTopicCreated, topicRequestsOf } from "./sync-create-topic.testing"
import { FORUM } from "./sync-requests.testing"
import { seedSendChats } from "./sync-send.testing"
import { syncFixture, type SyncFixture } from "./sync.testing"

let fixture: SyncFixture

beforeAll(async () => {
  fixture = syncFixture()
  seedSendChats(fixture, { mirrorForum: true })
  await fixture.running()
  fixture.client.setTopicAnswer((call) => forumTopicCreated(call))
})

afterAll(() => fixture.close())

const refusal = (params: unknown) => failureOf(createTopic(fixture, params as Record<string, unknown>))

describe("create_topic parameters", () => {
  const ok = { chat: FORUM, title: TITLE }
  const bad: [string, unknown][] = [
    ["no parameters", undefined],
    ["a list", [FORUM, TITLE]],
    ["no chat", { title: TITLE }],
    ["an empty chat", { ...ok, chat: "" }],
    ["a chat that is a number", { ...ok, chat: 7200000001 }],
    ["a title that is a number", { ...ok, title: 5 }],
    ["a null title", { ...ok, title: null }],
    ["an empty title", { ...ok, title: "" }],
    ["a blank title", { ...ok, title: " \n\t " }],
    ["a title with blank space before it", { ...ok, title: ` ${TITLE}` }],
    ["a title with a line break after it", { ...ok, title: `${TITLE}\n` }],
    ["a title one unit over the most", { ...ok, title: "a".repeat(TOPIC_TITLE_MAX_UNITS + 1) }],
    ["an emoji title one unit over the most", { ...ok, title: `${"😀".repeat(TOPIC_TITLE_MAX_UNITS / 2)}a` }],
    ["a field it does not take", { ...ok, icon: 1 }],
    ["a field named __proto__", Object.fromEntries([...Object.entries(ok), ["__proto__", 1]])],
  ]

  for (const [name, params] of bad) {
    test(`refuses ${name}`, async () => {
      expect(await refusal(params)).toMatchObject({ code: "invalid_argument" })
      expect(topicRequestsOf(fixture)).toEqual([])
    })
  }

  test("never echoes the title it refuses", async () => {
    const secret = `${"s".repeat(TOPIC_TITLE_MAX_UNITS)}+15550100123`

    expect((await refusal({ ...ok, title: secret })).message).not.toContain("15550100123")
  })

  test("takes a title of exactly the most units, though it is half as many characters long as emoji", async () => {
    const title = "😀".repeat(TOPIC_TITLE_MAX_UNITS / 2)
    expect(title.length).toBe(TOPIC_TITLE_MAX_UNITS)

    expect(await createTopic(fixture, { ...ok, title })).toEqual({ topic: NEW_TOPIC })
    expect(topicRequestsOf(fixture).at(-1)?.request.title).toBe(title)
  })

  test("takes the blank space inside a title as it is", async () => {
    const title = "first\t second  third"

    await createTopic(fixture, { ...ok, title })

    expect(topicRequestsOf(fixture).at(-1)?.request.title).toBe(title)
  })
})
