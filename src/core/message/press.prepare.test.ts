import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import type { ServiceCalls } from "../chat/read.testing"
import { recordDeleted } from "../telegram/mirror-rows"
import { NOW, OTHER_USER, USER } from "../telegram/mirror.testing"
import { invoke } from "../tool"
import { DOWNLOAD_CONTEXT } from "../tool.testing"
import { createActionFixture, THEIR_ID, type ActionFixture } from "./action.testing"
import { telegramMessagePress } from "./press"

let t: ActionFixture
let calls: ServiceCalls

beforeEach(async () => {
  t = createActionFixture()
  calls = await t.servePress()
})

afterEach(async () => {
  await t.stopServices()
  t.close()
})

describe("press: the mirror is checked before any request", () => {
  test("a chat the mirror lacks is not found", async () => {
    t.pressable()
    expect((await t.pressFails({ chat: OTHER_USER })).code).toBe("not_found")
    expect(calls).toHaveLength(0)
  })

  test("a message the mirror lacks is not found", async () => {
    t.pressable()
    expect(await t.pressFails({ id: 99 })).toMatchObject({
      code: "not_found",
      message: "No message 99 in this chat; nothing was pressed.",
    })
    expect(calls).toHaveLength(0)
  })

  test("a message the mirror has as deleted is not found", async () => {
    t.pressable()
    recordDeleted(t.mirror, USER, 99, NOW)
    expect(await t.pressFails({ id: 99 })).toMatchObject({
      code: "not_found",
      message: "This message was deleted; nothing was pressed.",
    })
    expect(calls).toHaveLength(0)
  })

  test("a chat the user has left is forbidden", async () => {
    t.pressable()
    t.follow({ left: true })
    expect((await t.pressFails()).code).toBe("forbidden")
    expect(calls).toHaveLength(0)
  })

  test("a message with no button at the place is stale", async () => {
    t.pressable()
    expect(await t.pressFails({ row: 3, column: 1 })).toMatchObject({
      code: "stale",
      message: "The message has no button at row 3, column 1 as the mirror has it; read the message again.",
    })
    expect(calls).toHaveLength(0)
  })

  test("a message whose buttons the mirror does not hold is stale", async () => {
    t.pressable({ buttons: null })
    expect((await t.pressFails()).code).toBe("stale")
    expect(calls).toHaveLength(0)
  })

  test("a label that differs from the mirror's is stale, and is never echoed", async () => {
    t.pressable()
    const error = await t.pressFails({ label: "Zq9secret" })
    expect(error).toMatchObject({
      code: "stale",
      message: "The button at row 1, column 1 reads differently as the mirror has it; read the message again.",
    })
    expect(error.message).not.toContain("Zq9secret")
    expect(error.message).not.toContain("Yes")
    expect(calls).toHaveLength(0)
  })

  test("a button that asks for the two-step password is forbidden", async () => {
    t.pressable()
    expect(await t.pressFails({ row: 2, column: 1, label: "Pay" })).toMatchObject({
      code: "forbidden",
      message: "This button asks for the account's two-step password; it is not pressed here.",
    })
    expect(calls).toHaveLength(0)
  })

  test("a button of another kind is invalid, naming the kind", async () => {
    t.pressable()
    expect(await t.pressFails({ row: 1, column: 2, label: "Site" })).toMatchObject({
      code: "invalid_argument",
      message: "This is a `url` button, not a callback; only callback buttons are pressed.",
    })
    expect(calls).toHaveLength(0)
  })

  test("an excluded chat is refused as an unknown chat", async () => {
    t.pressable()
    const ctx = { cwd: t.stateDir, stateDir: t.stateDir, ...DOWNLOAD_CONTEXT, options: { exclude_chats: [USER] } }
    await expect(
      invoke(telegramMessagePress, { chat: USER, id: THEIR_ID, row: 1, column: 1, label: "Yes" }, ctx),
    ).rejects.toMatchObject({ code: "not_found" })
    expect(calls).toHaveLength(0)
  })

  test("a callback button, even one with no label, goes through to the service", async () => {
    t.pressable()
    await t.press()
    await t.press({ row: 2, column: 2, label: "" })
    expect(calls).toHaveLength(2)
  })
})
