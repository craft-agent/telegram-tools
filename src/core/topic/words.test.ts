import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { callDescription } from "../describe"
import { SUPERGROUP } from "../telegram/mirror.testing"
import { DOWNLOAD_CONTEXT } from "../tool.testing"
import { translator } from "../words"
import { telegramTopicCreate } from "./create"
import { createTopicFixture, type TopicFixture } from "./create.testing"
import { TOPIC_TRANSLATIONS } from "./words"

const ja = translator(TOPIC_TRANSLATIONS, "ja")

let t: TopicFixture

beforeEach(() => {
  t = createTopicFixture()
})

afterEach(async () => {
  await t.stopServices()
  t.close()
})

/** The description of a create that exercises every branch: the headline and the title. */
async function fullDescription() {
  t.known({ id: SUPERGROUP, kind: "supergroup", name: "Old Friends", username: null })
  const ctx = { cwd: t.stateDir, stateDir: t.stateDir, ...DOWNLOAD_CONTEXT }
  return (await callDescription(telegramTopicCreate, { chat: SUPERGROUP, title: "Plans" }, ctx))!
}

describe("TOPIC_TRANSLATIONS", () => {
  test("has a Japanese word for every word the topic tool writes", async () => {
    const description = await fullDescription()
    const words = [
      telegramTopicCreate.title,
      telegramTopicCreate.intent!,
      description.headline!.text,
      description.text!.label,
    ]
    expect(Object.keys(TOPIC_TRANSLATIONS.ja!).sort()).toEqual(words.sort())
  })

  test("keeps the placeholders of the headline, so the translator gives the Japanese", async () => {
    const headline = (await fullDescription()).headline!.text
    expect(ja.template(headline)).toBe(TOPIC_TRANSLATIONS.ja![headline]!)
    expect(ja.template(headline)).toContain("{chat}")
  })
})
