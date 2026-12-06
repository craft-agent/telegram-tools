import { tl } from "@mtcute/core"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { failureOf } from "./service.testing"
import { answered, type FakeActionScript } from "./sync-client-send.testing"
import { KEPT } from "./sync-requests.testing"
import { MENU, MENU_KEYBOARD, buttonsStored, menuMessage, press, pressesOf, seedPressChats } from "./sync-press.testing"
import { syncFixture, type SyncFixture } from "./sync.testing"

let fixture: SyncFixture
let outcome: Awaited<ReturnType<SyncFixture["running"]>>["outcome"]

beforeEach(async () => {
  fixture = syncFixture()
  seedPressChats(fixture)
  outcome = (await fixture.running()).outcome
  fixture.client.setHistory(KEPT, menuMessage(MENU_KEYBOARD))
})

afterEach(() => fixture.close())

/** An answer that comes after the connection dropped and came back, as a reconnect during the call shows. */
const afterReconnect =
  (error: Error): FakeActionScript =>
  () => {
    fixture.client.drop()
    fixture.client.regain()
    return error
  }

const YES = { chat: KEPT, id: MENU, row: 1, column: 1, label: "Yes", edited: null }
const failure = () => failureOf(press(fixture, YES))

const REFUSALS: [string, tl.RpcError, string][] = [
  ["a flood wait", answered(420, "FLOOD_WAIT_30"), "rate_limited"],
  ["a message that is gone", answered(400, "MESSAGE_ID_INVALID"), "not_found"],
  ["a message id Telegram does not know", answered(400, "MSG_ID_INVALID"), "not_found"],
  ["data the bot no longer takes", answered(400, "DATA_INVALID"), "stale"],
  ["a missing password", answered(400, "PASSWORD_MISSING"), "forbidden"],
  ["a wrong password", answered(400, "PASSWORD_HASH_INVALID"), "forbidden"],
  ["a chat that does not take presses", answered(403, "CHAT_WRITE_FORBIDDEN"), "forbidden"],
  ["a chat that is gone", answered(400, "PEER_ID_INVALID"), "not_found"],
  ["a refusal of another name", answered(403, "SOMETHING_NEW"), "upstream_error"],
]

describe("a press Telegram refuses", () => {
  for (const [name, error, code] of REFUSALS) {
    test(`${name} is ${code} with nothing pressed, and the call is not repeated`, async () => {
      fixture.client.setActionAnswer(error)

      const refused = await failure()

      expect(refused).toMatchObject({ code })
      expect(refused.message).toMatch(/(nothing was pressed\.|the press did not happen\. Try again in \d+ seconds\.)$/)
      expect(pressesOf(fixture)).toHaveLength(1)
      expect(fixture.pauses).toEqual([])
    })
  }

  test("says a button the bot no longer takes is stale, with Telegram's name for it", async () => {
    fixture.client.setActionAnswer(answered(400, "DATA_INVALID"))

    expect(await failure()).toMatchObject({
      code: "stale",
      message: "The bot no longer takes this button (DATA_INVALID); nothing was pressed.",
    })
  })

  test("a refusal for lack of permission says the account may not press there", async () => {
    fixture.client.setActionAnswer(answered(403, "CHAT_WRITE_FORBIDDEN"))

    expect((await failure()).message).toBe(
      "Telegram does not let this account press here (CHAT_WRITE_FORBIDDEN); nothing was pressed.",
    )
  })
})

describe("a press whose connection came back during the call", () => {
  for (const [name, error] of REFUSALS) {
    test(`is uncertain even for ${name}`, async () => {
      fixture.client.setActionAnswer(afterReconnect(error))

      const refused = await failure()

      expect(refused).toMatchObject({ code: "uncertain" })
      expect(refused.message).toContain("The press may have gone through")
      expect(refused.message).toEndWith("Check the message in the chat before pressing it again.")
      expect(pressesOf(fixture)).toHaveLength(1)
    })
  }
})

describe("a press that may have gone through", () => {
  const others: [string, Error][] = [
    ["a bot that did not answer in time", answered(400, "BOT_RESPONSE_TIMEOUT")],
    ["a gateway timeout", answered(-503, "Timeout")],
    ["mtcute's own timeout", answered(400, "TIMEOUT")],
    ["a server error", answered(500, "INTERNAL")],
    ["an error that is not Telegram's", new Error("socket to +15550100123 broke")],
  ]
  for (const [name, error] of others) {
    test(`${name} is uncertain, with the advice to check the message`, async () => {
      fixture.client.setActionAnswer(error)

      const refused = await failure()

      expect(refused).toMatchObject({ code: "uncertain" })
      expect(refused.message).toContain("The press may have gone through")
      expect(refused.message).not.toContain("15550100123")
      expect(pressesOf(fixture)).toHaveLength(1)
    })
  }

  test("a bot that did not answer in time says so by Telegram's name for it", async () => {
    fixture.client.setActionAnswer(answered(400, "BOT_RESPONSE_TIMEOUT"))

    expect((await failure()).message).toBe(
      "The press may have gone through (Telegram answered BOT_RESPONSE_TIMEOUT). Check the message in the chat before pressing it again.",
    )
  })

  test("a session that ended is uncertain, and the service ends after the answer", async () => {
    fixture.client.setActionAnswer(answered(401, "SESSION_REVOKED"))

    expect(await failure()).toMatchObject({ code: "uncertain" })
    expect(await outcome).toMatchObject({ status: "logged out" })
  })
})

describe("a press that never reaches the button", () => {
  test("is told as it is when Telegram no longer gives the chat, with nothing pressed", async () => {
    fixture.client.fail("getMessages", answered(400, "CHANNEL_PRIVATE"))

    expect(await failure()).toMatchObject({ code: "not_found" })
    expect(pressesOf(fixture)).toEqual([])
  })

  test("fails with the mirror's buttons kept when Telegram brings no message", async () => {
    fixture.client.setHistory(KEPT)

    await failure()

    expect(buttonsStored(fixture, KEPT, MENU)).toEqual([{ row: 1, column: 1, label: "Old", kind: "callback" }])
  })
})
