import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import type { ServiceCalls } from "../chat/read.testing"
import { ToolError } from "../errors"
import { OTHER_USER, SUPERGROUP } from "../telegram/mirror.testing"
import { TOPIC_TITLE_MAX_UNITS } from "../telegram/service-requests"
import { annotations, invoke } from "../tool"
import { DOWNLOAD_CONTEXT } from "../tool.testing"
import { telegramTopicCreate } from "./create"
import { CREATED, createTopicFixture, type TopicFixture } from "./create.testing"

let t: TopicFixture
let calls: ServiceCalls

beforeEach(() => {
  t = createTopicFixture()
})

afterEach(async () => {
  await t.stopServices()
  t.close()
})

const context = () => ({ cwd: t.stateDir, stateDir: t.stateDir, ...DOWNLOAD_CONTEXT })

describe("topic create: the tool", () => {
  test("is an add of the sends toolset", () => {
    expect(telegramTopicCreate).toMatchObject({ id: "telegram_topic_create", toolset: "sends", class: "add" })
    expect(annotations(telegramTopicCreate)).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    })
  })

  const targets = (args: object) => telegramTopicCreate.targets?.({ ...args } as never, context())

  test("names the account and the chat it writes to", async () => {
    expect(await targets({ chat: SUPERGROUP })).toEqual([`default/${SUPERGROUP}`])
    expect(await targets({ chat: OTHER_USER, account: "default" })).toEqual([`default/${OTHER_USER}`])
  })

  test("cannot tell what it writes to when the account or the chat is not usable", async () => {
    expect(await targets({ chat: SUPERGROUP, account: "elsewhere" })).toEqual(["*"])
    expect(await targets({ chat: "Old Friends" })).toEqual(["*"])
  })

  test("says what it needs, what a result means and what `uncertain` asks", () => {
    const { description } = telegramTopicCreate
    expect(description).toContain("`telegram_chat_read`")
    expect(description).toContain("`telegram_message_send`")
    expect(description).toContain("`telegram_file_send`")
    expect(description).toContain(`1 to ${TOPIC_TITLE_MAX_UNITS} characters`)
    expect(description).toContain("without one")
    expect(description).toContain("instead of creating one")
    expect(description).toContain("sync service running")
    expect(description).toContain("`uncertain`")
    expect(description).toContain("before creating it again")
    expect(description).toContain("duplicate")
    expect(description).toContain("`forbidden`")
  })
})

describe("topic create: the request", () => {
  test("sends the chat and the trimmed title, as a write", async () => {
    calls = await t.serveCreate()
    await t.create({ title: "  Plans \n" })
    expect(calls).toEqual([{ method: "create_topic", params: { chat: SUPERGROUP, title: "Plans" } }])
  })

  test("sends no title when none is given", async () => {
    calls = await t.serveCreate()
    await t.create({ title: undefined })
    expect(calls).toEqual([{ method: "create_topic", params: { chat: SUPERGROUP } }])
  })

  test("is a write: a reply lost after the request was written is uncertain, never a plain failure", async () => {
    await t.serveLost()
    const error = await t.createFails()
    expect(error.code).toBe("uncertain")
    expect(error.message).toContain("may have taken effect")
  })

  test("a signal already aborted creates nothing", async () => {
    calls = await t.serveCreate()
    const controller = new AbortController()
    controller.abort()
    await expect(
      invoke(telegramTopicCreate, { chat: SUPERGROUP, title: "Plans" }, { ...context(), signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(calls).toHaveLength(0)
  })
})

describe("topic create: the result", () => {
  test("gives the new topic's id and says to send to it", async () => {
    await t.serveCreate()
    const result = await t.create()
    expect(result).toEqual({
      chat: SUPERGROUP,
      topic: CREATED.topic,
      note: "The topic was created. Send to it with `telegram_message_send` and this `topic`.",
    })
  })

  test("a duplicate with its id says it exists once and not to create it again", async () => {
    await t.serveCreate(() => ({ topic: 12, duplicate: true }))
    const result = await t.create()
    expect(result).toMatchObject({ chat: SUPERGROUP, topic: 12, duplicate: true })
    expect(result.note).toContain("had already created the topic")
    expect(result.note).toContain("Do not create it again")
    expect(result.note).not.toContain("not known yet")
  })

  test("a duplicate without an id says it is not known yet and where it will show", async () => {
    await t.serveCreate(() => ({ duplicate: true }))
    const result = await t.create()
    expect(result).toMatchObject({ chat: SUPERGROUP, duplicate: true })
    expect(result).not.toHaveProperty("topic")
    expect(result.note).toContain("Do not create it again")
    expect(result.note).toContain("Its id is not known yet")
    expect(result.note).toContain("`telegram_chat_read` `topics`")
  })
})

describe("topic create: the service's answers pass through unchanged", () => {
  test.each([
    new ToolError("forbidden", "You cannot create topics in this chat; nothing was created."),
    new ToolError("not_found", "No chat with this id in the chat list; refresh it, or check the id."),
    new ToolError("invalid_argument", "This chat has no topics; nothing was created."),
    new ToolError("rate_limited", "Telegram asks to wait 30 seconds before the next send."),
    new ToolError("uncertain", "The topic may have been created (the connection was lost); check before again."),
    new ToolError("upstream_error", "Telegram refused the request (TOPIC_TITLE_EMPTY)."),
  ])("%p", async (refusal) => {
    await t.serveCreate(() => {
      throw refusal
    })
    const failure = await t.createFails()
    expect(failure).toMatchObject({ code: refusal.code, message: refusal.message })
    expect(failure.details).toBeUndefined()
  })

  test("the service not running is the client's error", async () => {
    const error = await t.createFails()
    expect(error.code).toBe("upstream_error")
    expect(error.message).toContain("sync service is not running")
  })
})
