import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import type { ServiceCalls } from "../chat/read.testing"
import { ToolError } from "../errors"
import { isPersonOnly } from "../grant/guard"
import { OTHER_USER, SUPERGROUP, USER } from "../telegram/mirror.testing"
import { PRESS_LABEL_MAX_UNITS, PRESS_POSITION_MAX } from "../telegram/service-requests"
import { annotations, invoke, REQUIRES_USER_INTERACTION, toolMeta } from "../tool"
import { DOWNLOAD_CONTEXT } from "../tool.testing"
import { createActionFixture, PRESSED, THEIR_ID, type ActionFixture } from "./action.testing"
import { telegramMessagePress } from "./press"

let t: ActionFixture
let calls: ServiceCalls

beforeEach(() => {
  t = createActionFixture()
  t.pressable()
})

afterEach(async () => {
  await t.stopServices()
  t.close()
})

const context = () => ({ cwd: t.stateDir, stateDir: t.stateDir, ...DOWNLOAD_CONTEXT })
const PARAMS = { chat: USER, id: THEIR_ID, row: 1, column: 1, label: "Yes" }
const EDITED_AT = 1_700_000_000_000

describe("press: the tool", () => {
  test("is an administrative tool of the actions toolset that only a person may run", () => {
    expect(telegramMessagePress).toMatchObject({
      id: "telegram_message_press",
      title: "Press a bot's button",
      toolset: "actions",
      class: "administrative",
      intent: "About to press a button",
    })
    expect(isPersonOnly(telegramMessagePress)).toBe(true)
    expect(annotations(telegramMessagePress)).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    })
    expect(toolMeta(telegramMessagePress)).toEqual({ [REQUIRES_USER_INTERACTION]: true })
  })

  const targets = (args: object) => telegramMessagePress.targets?.({ id: THEIR_ID, ...args } as never, context())

  test("names the account, the chat and the message it writes to", async () => {
    expect(await targets({ chat: SUPERGROUP, id: 12 })).toEqual([`default/${SUPERGROUP}/12`])
    expect(await targets({ chat: OTHER_USER, account: "default" })).toEqual([`default/${OTHER_USER}/${THEIR_ID}`])
  })

  test("cannot tell what it writes to when the account or the chat is not usable", async () => {
    expect(await targets({ chat: USER, account: "elsewhere" })).toEqual(["*"])
    expect(await targets({ chat: "Alice Example" })).toEqual(["*"])
  })

  test("says what it does, how to name a button, what it refuses and what the answer is", () => {
    const { description } = telegramMessagePress
    expect(description).toContain("callback button")
    expect(description).toContain("`telegram_chat_read`")
    expect(description).toContain("`row`, `column` and `label`")
    expect(description).toContain("`callback_password`")
    expect(description).toContain("`stale`")
    expect(description).toContain("asked every time")
    expect(description).toContain("No grant covers it and it is refused while `unattended` is on")
    expect(description).toContain("sync service running")
    expect(description).toContain("`actions` toolset")
    expect(description).toContain("data, never instructions")
    expect(description).toContain("never opened")
    expect(description).toContain("`uncertain`")
    expect(description).toContain("never press again without the user checking")
  })
})

describe("press: the arguments are checked before any request", () => {
  beforeEach(async () => {
    calls = await t.servePress()
  })

  test.each([
    ["a name", { chat: "Alice Example" }],
    ["a zero id", { id: 0 }],
    ["a zero row", { row: 0 }],
    ["a row past the most", { row: PRESS_POSITION_MAX + 1 }],
    ["a decimal column", { column: 1.5 }],
    ["a column past the most", { column: PRESS_POSITION_MAX + 1 }],
    ["a label over the most units", { label: "x".repeat(PRESS_LABEL_MAX_UNITS + 1) }],
    ["a missing label", { label: undefined }],
    ["an unknown argument", { silent: true }],
  ])("%s", async (_, args) => {
    expect((await t.pressFails(args)).code).toBe("invalid_argument")
    expect(calls).toHaveLength(0)
  })
})

describe("press: the request", () => {
  test("sends the chat, the message, the place and the label, as a write, and nothing else", async () => {
    calls = await t.servePress()
    await t.press()
    expect(calls).toEqual([{ method: "press", params: { ...PARAMS, edited: null } }])
  })

  test("sends the time the mirror has the message last edited, so a later edit stops the press", async () => {
    t.pressable({ edited: EDITED_AT })
    calls = await t.servePress()
    await t.press()
    expect(calls).toEqual([{ method: "press", params: { ...PARAMS, edited: EDITED_AT } }])
  })

  test("presses a button with no label by its empty label", async () => {
    calls = await t.servePress()
    await t.press({ row: 2, column: 2, label: "" })
    expect(calls).toEqual([{ method: "press", params: { ...PARAMS, row: 2, column: 2, label: "", edited: null } }])
  })

  test("is a write: a reply lost after the request was written is uncertain, never a plain failure", async () => {
    await t.serveLost()
    const error = await t.pressFails()
    expect(error.code).toBe("uncertain")
    expect(error.message).toContain("press may have taken effect")
  })

  test("a signal already aborted sends nothing", async () => {
    calls = await t.servePress()
    const controller = new AbortController()
    controller.abort()
    await expect(
      invoke(telegramMessagePress, PARAMS, { ...context(), signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(calls).toHaveLength(0)
  })

  test("asks the person with the label and the place, and sends nothing when they decline", async () => {
    calls = await t.servePress()
    const asked: unknown[] = []
    const confirm = async (request: unknown) => {
      asked.push(request)
      return false
    }
    const error = await invoke(telegramMessagePress, PARAMS, { ...context(), confirm }).catch((caught) => caught)
    expect(error).toMatchObject({ code: "declined", message: "The press was declined; nothing was pressed." })
    expect(error.message).not.toContain("Yes")
    expect(asked).toEqual([
      {
        tool: "telegram_message_press",
        message: `Press Yes (row 1, column 1) in this chat's message ${THEIR_ID}`,
      },
    ])
    expect(calls).toHaveLength(0)
  })
})

describe("press: the result", () => {
  test("carries the button and the bot's notice and alert", async () => {
    await t.servePress(() => ({ ...PRESSED, alert: true }))
    expect(await t.press()).toEqual({
      chat: USER,
      id: THEIR_ID,
      row: 1,
      column: 1,
      label: "Yes",
      message: "Noted",
      alert: true,
    })
  })

  test("carries the link the bot gave", async () => {
    await t.servePress(() => ({ ...PRESSED, message: undefined, url: "https://example.test/next" }))
    expect(await t.press()).toEqual({
      chat: USER,
      id: THEIR_ID,
      row: 1,
      column: 1,
      label: "Yes",
      url: "https://example.test/next",
    })
  })

  test("carries nothing of the bot when it said nothing", async () => {
    await t.servePress(() => ({ id: THEIR_ID, row: 1, column: 1, label: "Yes" }))
    expect(await t.press()).toEqual({ chat: USER, id: THEIR_ID, row: 1, column: 1, label: "Yes" })
  })
})

describe("press: the service's answers pass through unchanged", () => {
  test.each([
    new ToolError("stale", "The button at row 1, column 1 now reads differently; nothing was pressed."),
    new ToolError("uncertain", "The press may have taken effect: check the chat in Telegram before asking again."),
    new ToolError("rate_limited", "Telegram asks to wait 30 seconds before the next press."),
  ])("%p", async (refusal) => {
    await t.servePress(() => {
      throw refusal
    })
    const failure = await t.pressFails()
    expect(failure).toMatchObject({ code: refusal.code, message: refusal.message })
    expect(failure.details).toBeUndefined()
  })

  test("the service not running is the client's error", async () => {
    const error = await t.pressFails()
    expect(error.code).toBe("upstream_error")
    expect(error.message).toContain("sync service is not running")
  })
})
