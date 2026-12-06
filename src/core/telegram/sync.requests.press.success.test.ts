import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { FORUM, KEPT } from "./sync-requests.testing"
import {
  DATA,
  MENU,
  MENU_IN_FORUM,
  MENU_KEYBOARD,
  OTHER_DATA,
  SITE,
  botAnswer,
  buttonsStored,
  callbackButton,
  forumMenuMessage,
  keyboard,
  menuMessage,
  press,
  pressesOf,
  seedPressChats,
} from "./sync-press.testing"
import { syncFixture, type SyncFixture } from "./sync.testing"

let fixture: SyncFixture

beforeEach(async () => {
  fixture = syncFixture()
  seedPressChats(fixture)
  await fixture.running()
  fixture.client.setHistory(KEPT, menuMessage(MENU_KEYBOARD))
  fixture.client.setActionAnswer(botAnswer())
})

afterEach(() => fixture.close())

const YES = { chat: KEPT, id: MENU, row: 1, column: 1, label: "Yes", edited: null }

describe("a press Telegram accepts", () => {
  test("is one call with the button's data and nothing else, with retries and sleeps off and a bounded wait", async () => {
    expect(await press(fixture, YES)).toEqual({ id: MENU, row: 1, column: 1, label: "Yes" })

    const [only, ...rest] = pressesOf(fixture)
    expect(rest).toEqual([])
    expect(only?.options).toMatchObject({ maxRetryCount: 0, floodSleepThreshold: 0, timeout: 15_000 })
    expect(only?.options.abortSignal).toBeInstanceOf(AbortSignal)
    expect(only?.request).toEqual({
      _: "messages.getBotCallbackAnswer",
      peer: { _: "inputPeerUser", userId: Number(KEPT), accessHash: expect.anything() },
      msgId: MENU,
      data: DATA,
    })
    expect(only?.request).not.toHaveProperty("game")
    expect(only?.request).not.toHaveProperty("password")
  })

  test("takes the message from Telegram again first, by its chat", async () => {
    await press(fixture, YES)

    expect(fixture.client.argsOf("getMessages")).toEqual([{ chat: Number(KEPT), ids: MENU }])
  })

  test("presses the button at the place named, not the first", async () => {
    await press(fixture, { ...YES, row: 3, label: "" })

    expect(pressesOf(fixture).map(({ request }) => request.data)).toEqual([OTHER_DATA])
  })

  test("in a supergroup goes to its channel", async () => {
    fixture.client.setHistory(FORUM, forumMenuMessage(keyboard([callbackButton("Go")])))

    expect(
      await press(fixture, { chat: FORUM, id: MENU_IN_FORUM, row: 1, column: 1, label: "Go", edited: null }),
    ).toMatchObject({
      id: MENU_IN_FORUM,
    })

    expect(pressesOf(fixture)[0]?.request).toMatchObject({ peer: { _: "inputPeerChannel" }, msgId: MENU_IN_FORUM })
    expect(buttonsStored(fixture, FORUM, MENU_IN_FORUM)).toEqual([{ row: 1, column: 1, label: "Go", kind: "callback" }])
  })

  test("asks nothing of mtcute's update state, which has nothing to take", async () => {
    await press(fixture, YES)

    expect(fixture.client.handled).toEqual([])
  })
})

describe("what the bot answered", () => {
  test("a notice is the message, and not an alert", async () => {
    fixture.client.setActionAnswer(botAnswer({ message: "Saved" }))

    expect(await press(fixture, YES)).toEqual({ id: MENU, row: 1, column: 1, label: "Yes", message: "Saved" })
  })

  test("an alert says it is one", async () => {
    fixture.client.setActionAnswer(botAnswer({ message: "Are you sure?", alert: true }))

    expect(await press(fixture, YES)).toEqual({
      id: MENU,
      row: 1,
      column: 1,
      label: "Yes",
      message: "Are you sure?",
      alert: true,
    })
  })

  test("a link is given as it is, and never opened", async () => {
    fixture.client.setActionAnswer(botAnswer({ hasUrl: true, url: SITE }))

    expect(await press(fixture, YES)).toEqual({ id: MENU, row: 1, column: 1, label: "Yes", url: SITE })
    expect(fixture.client.argsOf("call")).toHaveLength(1)
  })

  test("a notice with a link has both", async () => {
    fixture.client.setActionAnswer(botAnswer({ message: "Open it", hasUrl: true, url: SITE }))

    expect(await press(fixture, YES)).toMatchObject({ message: "Open it", url: SITE })
  })

  test("nothing at all leaves the answer with the button only", async () => {
    expect(Object.keys(await press(fixture, YES)).sort()).toEqual(["column", "id", "label", "row"])
  })

  test("an alert flag without a notice still says it is an alert", async () => {
    fixture.client.setActionAnswer(botAnswer({ alert: true }))

    expect(await press(fixture, YES)).toMatchObject({ alert: true })
  })

  test("an alert that is false is left out", async () => {
    fixture.client.setActionAnswer(botAnswer({ message: "Hi", alert: false }))

    expect(await press(fixture, YES)).not.toHaveProperty("alert")
  })
})

describe("the message taken again for a press", () => {
  test("replaces the buttons the mirror had, and keeps no data of any button", async () => {
    expect(buttonsStored(fixture, KEPT, MENU)).toEqual([{ row: 1, column: 1, label: "Old", kind: "callback" }])

    await press(fixture, YES)

    expect(buttonsStored(fixture, KEPT, MENU)).toEqual([
      { row: 1, column: 1, label: "Yes", kind: "callback" },
      { row: 1, column: 2, label: "Site", kind: "url", url: SITE },
      { row: 2, column: 1, label: "Pay", kind: "callback_password" },
      { row: 2, column: 2, label: "App", kind: "web_app" },
      { row: 3, column: 1, label: "", kind: "callback" },
    ])
    const stored = JSON.stringify(fixture.mirror((mirror) => mirror.prepare("SELECT * FROM messages").all()))
    expect(stored).not.toContain(Buffer.from(DATA).toString("base64"))
    expect(stored).not.toContain("secret")
  })

  test("is recorded even when the button asked for is not pressed", async () => {
    await press(fixture, { ...YES, label: "No" }).catch(() => undefined)

    expect(buttonsStored(fixture, KEPT, MENU)).toHaveLength(5)
  })

  test("clears the buttons of a message the bot took them off", async () => {
    fixture.client.setHistory(KEPT, menuMessage(undefined))

    await press(fixture, YES).catch(() => undefined)

    expect(buttonsStored(fixture, KEPT, MENU)).toBeNull()
  })

  test("changes no other message", async () => {
    await press(fixture, YES)

    expect(buttonsStored(fixture, FORUM, MENU_IN_FORUM)).toEqual([
      { row: 1, column: 1, label: "Old", kind: "callback" },
    ])
  })
})
