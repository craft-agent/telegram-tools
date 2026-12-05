import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { callDescription } from "../describe"
import { OTHER_USER, SUPERGROUP, USER } from "../telegram/mirror.testing"
import { DOWNLOAD_CONTEXT } from "../tool.testing"
import { telegramTopicCreate } from "./create"
import { createTopicFixture, type TopicFixture } from "./create.testing"

let t: TopicFixture

beforeEach(() => {
  t = createTopicFixture()
})

afterEach(async () => {
  await t.stopServices()
  t.close()
})

const context = () => ({ cwd: t.stateDir, stateDir: t.stateDir, ...DOWNLOAD_CONTEXT })
const describeCall = (args: object) => callDescription(telegramTopicCreate, args, context())

describe("topic create: the approval description", () => {
  test("states the intent", () => {
    expect(telegramTopicCreate.intent).toBe("About to create a topic")
  })

  test("names the chat by the mirror's name and shows the trimmed title", async () => {
    t.known({ id: SUPERGROUP, kind: "supergroup", name: "Old Friends", username: null })
    expect(await describeCall({ chat: SUPERGROUP, title: "  Plans \n" })).toEqual({
      headline: { text: "About to create a topic in {chat}", values: { chat: "Old Friends" } },
      facts: [{ label: "Chat", value: { text: "Supergroup" } }],
      text: { label: "Topic title", body: "Plans" },
    })
  })

  test("shows no text for a topic without a title", async () => {
    t.known({ id: USER, kind: "bot", name: "Helper Bot" })
    const description = await describeCall({ chat: USER })
    expect(description).toEqual({
      headline: { text: "About to create a topic in {chat}", values: { chat: "Helper Bot" } },
      facts: [{ label: "Chat", value: { text: "Bot" } }],
    })
    expect(description).not.toHaveProperty("text")
  })

  test("gives no headline for a chat without a name, and keeps the facts", async () => {
    t.known({ id: OTHER_USER, kind: "bot", name: null, username: null })
    const description = await describeCall({ chat: OTHER_USER, title: "Plans" })
    expect(description?.headline).toBeUndefined()
    expect(description?.facts).toEqual([{ label: "Chat", value: { text: "Bot" } }])
  })

  test("gives no description for a chat the mirror lacks, a name, or a blank title", async () => {
    t.known({ id: SUPERGROUP, kind: "supergroup", name: "Old Friends", username: null })
    expect(await describeCall({ chat: OTHER_USER, title: "Plans" })).toBeUndefined()
    expect(await describeCall({ chat: "Old Friends", title: "Plans" })).toBeUndefined()
    expect(await describeCall({ chat: SUPERGROUP, title: "   " })).toBeUndefined()
  })

  test("gives the same description for the same state", async () => {
    t.known({ id: SUPERGROUP, kind: "supergroup", name: "Old Friends", username: null })
    expect(await describeCall({ chat: SUPERGROUP, title: "Plans" })).toEqual(
      await describeCall({ chat: SUPERGROUP, title: "Plans" }),
    )
  })
})
