import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { callDescription, MAX_VALUE_LENGTH, wholeCallDescription } from "../describe"
import { NOW, OTHER_USER, USER } from "../telegram/mirror.testing"
import { DOWNLOAD_CONTEXT } from "../tool.testing"
import { BUTTONS, createActionFixture, THEIR_ID, type ActionFixture } from "./action.testing"
import { telegramMessagePress } from "./press"

let t: ActionFixture

beforeEach(() => {
  t = createActionFixture()
  t.pressable({ ts: NOW - 5000 })
})

afterEach(async () => {
  await t.stopServices()
  t.close()
})

const context = () => ({ cwd: t.stateDir, stateDir: t.stateDir, ...DOWNLOAD_CONTEXT })
const ARGS = { chat: USER, id: THEIR_ID, row: 1, column: 1, label: "Yes" }
const describeCall = (args: object = {}) => callDescription(telegramMessagePress, { ...ARGS, ...args }, context())
const whole = (args: object = {}) => wholeCallDescription(telegramMessagePress, { ...ARGS, ...args }, context())

describe("press: the approval description", () => {
  test("names the chat and the button, shows the message, the button and its place", async () => {
    expect(await describeCall()).toEqual({
      headline: {
        text: "About to press {button} on message {id} in {chat}",
        values: { id: String(THEIR_ID), chat: "Alice Example", button: "Yes" },
      },
      facts: [
        { label: "Chat", value: { text: "Person" } },
        { label: "Message", value: { text: "message {id}", values: { id: THEIR_ID } } },
        { label: "Current", value: "from Alice" },
        { label: "Button", value: "Yes" },
        { label: "Place", value: { text: "row {row}, column {column}", values: { row: 1, column: 1 } } },
      ],
      pins: { edited: String(NOW - 5000), buttons: JSON.stringify(BUTTONS) },
    })
  })

  test("takes the label from the mirror, never from the arguments", async () => {
    const description = await describeCall({ label: "Totally different" })
    expect(description?.headline?.values).toMatchObject({ button: "Yes" })
    expect(description?.facts[3]).toEqual({ label: "Button", value: "Yes" })
    expect(JSON.stringify(description)).not.toContain("Totally different")
  })

  test("shows the place the arguments name", async () => {
    const description = await describeCall({ row: 2, column: 1, label: "Pay" })
    expect(description?.facts[4]).toEqual({
      label: "Place",
      value: { text: "row {row}, column {column}", values: { row: 2, column: 1 } },
    })
    expect(description?.facts[3]).toEqual({ label: "Button", value: "Pay" })
  })

  test("says Saved Messages for the user's own chat", async () => {
    t.follow({ id: OTHER_USER, kind: "self", name: "Me", username: null })
    t.store({ chat: OTHER_USER, id: THEIR_ID, fromMe: true, sender: null, body: "a note", buttons: BUTTONS })
    const description = await describeCall({ chat: OTHER_USER })
    expect(description?.headline).toEqual({
      text: "About to press {button} on message {id} in Saved Messages",
      values: { id: String(THEIR_ID), button: "Yes" },
    })
  })

  test("keeps the button in a headline without the chat's name", async () => {
    await t.stopServices()
    t.close()
    t = createActionFixture()
    t.follow({ name: null })
    t.store({ id: THEIR_ID, body: "from Alice", buttons: BUTTONS })
    expect((await describeCall())?.headline).toEqual({
      text: "About to press {button} on message {id}",
      values: { id: String(THEIR_ID), button: "Yes" },
    })
  })

  test("cuts a long label to the budget of a fact's value", async () => {
    const label = "a".repeat(MAX_VALUE_LENGTH + 20)
    t.pressable({ ts: NOW - 5000, buttons: [{ row: 1, column: 1, label, kind: "callback" }] })
    const shown = (await whole({ label }))?.facts[3]?.value as string
    expect(Array.from(shown)).toHaveLength(MAX_VALUE_LENGTH)
    expect(shown.endsWith("…")).toBe(true)
  })

  test("pins the stored buttons, so a changed keyboard after the prompt is stale", async () => {
    const before = await whole()
    t.pressable({ ts: NOW - 5000, buttons: [{ row: 1, column: 1, label: "Yes", kind: "callback" }] })
    const changed = await whole()
    t.pressable({ ts: NOW - 5000, buttons: [{ row: 1, column: 1, label: "No", kind: "callback" }] })
    const relabelled = await whole()
    expect(before?.pins?.buttons).toBe(JSON.stringify(BUTTONS))
    expect(changed?.pins?.buttons).toBe(JSON.stringify([{ row: 1, column: 1, label: "Yes", kind: "callback" }]))
    expect(relabelled?.pins?.buttons).not.toBe(changed?.pins?.buttons)
  })

  test("gives no description for a call it would refuse", async () => {
    expect(await describeCall({ chat: OTHER_USER })).toBeUndefined()
    expect(await describeCall({ chat: "Alice Example" })).toBeUndefined()
    expect(await describeCall({ id: 99 })).toBeUndefined()
    expect(await describeCall({ row: 3 })).toBeUndefined()
    t.pressable({ id: 9, buttons: null })
    expect(await describeCall({ id: 9 })).toBeUndefined()
  })

  test("gives the same description for the same state", async () => {
    expect(await describeCall()).toEqual(await describeCall())
  })
})
