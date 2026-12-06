import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { PRESS_LABEL_MAX_UNITS, PRESS_POSITION_MAX } from "./service-requests"
import { failureOf } from "./service.testing"
import { INT32_MAX } from "./sync-request-params"
import { KEPT } from "./sync-requests.testing"
import { MENU, MENU_KEYBOARD, botAnswer, menuMessage, press, pressesOf, seedPressChats } from "./sync-press.testing"
import { syncFixture, type SyncFixture } from "./sync.testing"

let fixture: SyncFixture

beforeAll(async () => {
  fixture = syncFixture()
  seedPressChats(fixture)
  await fixture.running()
  fixture.client.setHistory(KEPT, menuMessage(MENU_KEYBOARD))
  fixture.client.setActionAnswer(botAnswer())
})

afterAll(() => fixture.close())

const refused = (params: unknown) => failureOf(press(fixture, params as Record<string, unknown>))

describe("press parameters", () => {
  const ok = { chat: KEPT, id: MENU, row: 1, column: 1, label: "Yes", edited: null }
  const bad: [string, unknown][] = [
    ["no parameters", undefined],
    ["a list", [KEPT, MENU, 1, 1, "Yes"]],
    ["no chat", { id: MENU, row: 1, column: 1, label: "Yes" }],
    ["a chat that is a number", { ...ok, chat: 7000000002 }],
    ["no id", { chat: KEPT, row: 1, column: 1, label: "Yes" }],
    ["an id of 0", { ...ok, id: 0 }],
    ["an id as text", { ...ok, id: "50" }],
    ["an id past what Telegram numbers", { ...ok, id: INT32_MAX + 1 }],
    ["no row", { chat: KEPT, id: MENU, column: 1, label: "Yes" }],
    ["a row of 0", { ...ok, row: 0 }],
    ["a row that is not whole", { ...ok, row: 1.5 }],
    ["a row as text", { ...ok, row: "1" }],
    ["a row past the most", { ...ok, row: PRESS_POSITION_MAX + 1 }],
    ["no column", { chat: KEPT, id: MENU, row: 1, label: "Yes" }],
    ["a column of 0", { ...ok, column: 0 }],
    ["a column that is negative", { ...ok, column: -1 }],
    ["a column as text", { ...ok, column: "1" }],
    ["a column past the most", { ...ok, column: PRESS_POSITION_MAX + 1 }],
    ["no label", { chat: KEPT, id: MENU, row: 1, column: 1 }],
    ["a label that is not text", { ...ok, label: 5 }],
    ["a label that is null", { ...ok, label: null }],
    ["a label over the most units", { ...ok, label: "x".repeat(PRESS_LABEL_MAX_UNITS + 1) }],
    ["no edit time", { chat: KEPT, id: MENU, row: 1, column: 1, label: "Yes" }],
    ["an edit time as text", { ...ok, edited: "1" }],
    ["an edit time that is negative", { ...ok, edited: -1 }],
    ["an edit time that is not whole", { ...ok, edited: 1.5 }],
    ["an edit time past the safe integers", { ...ok, edited: Number.MAX_SAFE_INTEGER + 1 }],
    ["a field it does not take", { ...ok, data: "AQID" }],
    ["a field named __proto__", Object.fromEntries([...Object.entries(ok), ["__proto__", 1]])],
  ]

  for (const [name, params] of bad) {
    test(`refuses ${name}`, async () => {
      expect(await refused(params)).toMatchObject({ code: "invalid_argument" })
      expect(pressesOf(fixture)).toEqual([])
      expect(fixture.client.argsOf("getMessages")).toEqual([])
    })
  }

  test("never echoes the label it refuses", async () => {
    const label = `secret+15550100123${"x".repeat(PRESS_LABEL_MAX_UNITS)}`

    expect((await refused({ ...ok, label })).message).not.toContain("15550100123")
  })

  test("takes the largest row and column and a label of the most units, leaving the button to be checked", async () => {
    const params = {
      ...ok,
      row: PRESS_POSITION_MAX,
      column: PRESS_POSITION_MAX,
      label: "x".repeat(PRESS_LABEL_MAX_UNITS),
    }

    expect(await refused(params)).toMatchObject({ code: "stale" })
    expect(pressesOf(fixture)).toEqual([])
  })

  test("takes null for a message never edited, and a time for one that was, leaving them to be compared", async () => {
    expect(await refused({ ...ok, edited: 0 })).toMatchObject({
      code: "stale",
      message: "The message changed since it was read; nothing was pressed. Read the message again.",
    })
    expect(pressesOf(fixture)).toEqual([])
  })

  test("takes a label that is empty", async () => {
    expect(await press(fixture, { ...ok, row: 3, label: "" })).toEqual({ id: MENU, row: 3, column: 1, label: "" })
    expect(pressesOf(fixture)).toHaveLength(1)
  })
})
