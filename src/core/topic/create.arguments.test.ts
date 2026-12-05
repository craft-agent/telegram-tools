import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import type { ServiceCalls } from "../chat/read.testing"
import { SUPERGROUP } from "../telegram/mirror.testing"
import { TOPIC_TITLE_MAX_UNITS } from "../telegram/service-requests"
import { telegramTopicCreate } from "./create"
import { createTopicFixture, type TopicFixture } from "./create.testing"

let t: TopicFixture
let calls: ServiceCalls

beforeEach(async () => {
  t = createTopicFixture()
  calls = await t.serveCreate()
})

afterEach(async () => {
  await t.stopServices()
  t.close()
})

/** Two UTF-16 units each. */
const EMOJI = "😀"

describe("topic create: the title is checked before any request", () => {
  test.each([
    ["an empty title", ""],
    ["a title of spaces", "   "],
    ["a title of line breaks and tabs", "\n\t \r\n"],
  ])("%s", async (_, title) => {
    const error = await t.createFails({ title })
    expect(error.code).toBe("invalid_argument")
    expect(error.message).toContain("title is blank")
    expect(calls).toHaveLength(0)
  })

  test("a title over the most says how long it is", async () => {
    const error = await t.createFails({ title: "a".repeat(TOPIC_TITLE_MAX_UNITS + 1) })
    expect(error.code).toBe("invalid_argument")
    expect(error.message).toContain(`${TOPIC_TITLE_MAX_UNITS + 1} characters`)
    expect(error.message).toContain(`at most ${TOPIC_TITLE_MAX_UNITS}`)
    expect(calls).toHaveLength(0)
  })

  test("counts UTF-16 units, not code points", async () => {
    const error = await t.createFails({ title: EMOJI.repeat(TOPIC_TITLE_MAX_UNITS / 2 + 1) })
    expect(error.message).toContain(`${TOPIC_TITLE_MAX_UNITS + 2} characters`)
    expect(calls).toHaveLength(0)
  })

  test("the most, after trimming, is accepted and goes out trimmed", async () => {
    const title = EMOJI.repeat(TOPIC_TITLE_MAX_UNITS / 2)
    await t.create({ title: `  \n${title}\t ` })
    expect(calls).toEqual([{ method: "create_topic", params: { chat: SUPERGROUP, title } }])
  })

  test("a title passes through trimmed, and no title stays absent", async () => {
    await t.create({ title: "  Plans \n" })
    await t.create({ title: undefined })
    expect(calls.map((call) => call.params)).toEqual([{ chat: SUPERGROUP, title: "Plans" }, { chat: SUPERGROUP }])
  })
})

describe("topic create: the other arguments are checked before any request", () => {
  test.each([
    ["a name", "Old Friends"],
    ["a username", "@old_friends"],
    ["a phone number", "+15550100"],
    ["an empty id", ""],
  ])("chat as %s", async (_, chat) => {
    const error = await t.createFails({ chat })
    expect(error.code).toBe("invalid_argument")
    expect(error.message).toContain("chat must be a chat id")
    expect(calls).toHaveLength(0)
  })

  test("a missing chat, a title that is not text, and unknown arguments", async () => {
    expect((await t.fail(telegramTopicCreate, { title: "Plans" })).code).toBe("invalid_argument")
    expect((await t.createFails({ title: 5 })).code).toBe("invalid_argument")
    const stray = await t.createFails({ topic: 3 })
    expect(stray.message).toContain("topic: unknown argument")
    expect(calls).toHaveLength(0)
  })
})
