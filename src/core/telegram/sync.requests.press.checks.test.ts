import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { FAKE_IDS, fakeMessage, fakeRichMessage, fakeUser, messageOf, userPeer } from "./fake-telegram.testing"
import { CHANNEL, messageRow } from "./mirror.testing"
import { failureOf } from "./service.testing"
import { OWN } from "./sync-action.testing"
import { KEPT, PLAIN, UNLISTED } from "./sync-requests.testing"
import { LEFT_GROUP } from "./sync-send.testing"
import {
  DATA,
  MENU,
  MENU_KEYBOARD,
  OTHER_DATA,
  botAnswer,
  buttonsStored,
  callbackButton,
  keyboard,
  menuMessage,
  pageCallbackButton,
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
const refused = (params: Record<string, unknown>) => failureOf(press(fixture, { ...YES, ...params }))

/** A refusal before Telegram is asked leaves no trace there: nothing is resolved, fetched or pressed. */
const nothingAsked = () => {
  expect(pressesOf(fixture)).toEqual([])
  expect(fixture.client.argsOf("resolvePeer")).toEqual([])
  expect(fixture.client.argsOf("getMessages")).toEqual([])
}

/** A refusal after the message was taken again: it was asked for, and nothing was pressed. */
const nothingPressed = () => {
  expect(fixture.client.argsOf("getMessages")).toHaveLength(1)
  expect(pressesOf(fixture)).toEqual([])
}

describe("a press the mirror shows cannot succeed", () => {
  test("in a chat it does not list is not found", async () => {
    expect(await refused({ chat: UNLISTED })).toMatchObject({ code: "not_found" })
    nothingAsked()
  })

  test("in a channel is not found while channels are off", async () => {
    expect(await refused({ chat: CHANNEL })).toMatchObject({ code: "not_found" })
    nothingAsked()
  })

  test("in a chat the account left is forbidden, and the answer says nothing was pressed", async () => {
    expect(await refused({ chat: LEFT_GROUP })).toMatchObject({
      code: "forbidden",
      message: "You are no longer in this chat; nothing was pressed.",
    })
    nothingAsked()
  })

  test("on a message the mirror lacks is not found", async () => {
    expect(await refused({ id: 77 })).toMatchObject({
      code: "not_found",
      message: "No message 77 in this chat; nothing was pressed.",
    })
    nothingAsked()
  })

  test("on a message in a chat the mirror does not keep is not found, since it holds no messages to check", async () => {
    expect(await refused({ chat: PLAIN })).toMatchObject({ code: "not_found" })
    nothingAsked()
  })

  test("on a message deleted for everyone is not found", async () => {
    expect(await refused({ id: OWN.deleted })).toMatchObject({
      code: "not_found",
      message: "This message was deleted; nothing was pressed.",
    })
    nothingAsked()
  })
})

describe("a message Telegram does not bring", () => {
  test("is not found when Telegram has none, and nothing is pressed", async () => {
    fixture.client.setHistory(KEPT)

    expect(await refused({})).toMatchObject({
      code: "not_found",
      message: "Telegram has no such message; nothing was pressed.",
    })
    nothingPressed()
  })

  test("is not found when the one Telegram brings belongs to another chat", async () => {
    const other = fakeMessage({ id: MENU, peerId: userPeer(FAKE_IDS.bot), replyMarkup: MENU_KEYBOARD })
    fixture.client.setHistory(KEPT, messageOf(other, fakeUser()))

    expect(await refused({})).toMatchObject({ code: "not_found" })
    nothingPressed()
  })
})

describe("a button that is not as the caller read it", () => {
  test("that is gone is stale, and nothing is pressed", async () => {
    expect(await refused({ row: 5 })).toMatchObject({
      code: "stale",
      message: "The message no longer has a button at row 5, column 1; nothing was pressed. Read the message again.",
    })
    nothingPressed()
  })

  test("in a column the row lacks is stale", async () => {
    expect(await refused({ column: 3 })).toMatchObject({ code: "stale" })
    nothingPressed()
  })

  test("whose label changed is stale, and the answer shows no label", async () => {
    const answer = await refused({ label: "Yes!" })

    expect(answer).toMatchObject({
      code: "stale",
      message: "The button at row 1, column 1 now reads differently; nothing was pressed. Read the message again.",
    })
    expect(answer.message).not.toContain("Yes")
    nothingPressed()
  })

  test("is compared as exact text: a different case or a trailing space is stale", async () => {
    for (const label of ["yes", "Yes "]) {
      expect(await refused({ label })).toMatchObject({ code: "stale" })
    }
    expect(pressesOf(fixture)).toEqual([])
  })

  test("is stale after the bot swapped the buttons, though the old ones are what the mirror showed", async () => {
    fixture.client.setHistory(KEPT, menuMessage(keyboard([callbackButton("No", OTHER_DATA)])))

    expect(await refused({})).toMatchObject({ code: "stale" })
    expect(pressesOf(fixture)).toEqual([])
  })

  test("leaves the mirror with the buttons Telegram has now, as the message was stored first", async () => {
    await refused({ label: "Yes!" })

    expect(buttonsStored(fixture, KEPT, MENU)).toEqual([
      { row: 1, column: 1, label: "Yes", kind: "callback" },
      { row: 1, column: 2, label: "Site", kind: "url", url: "https://example.test/go" },
      { row: 2, column: 1, label: "Pay", kind: "callback_password" },
      { row: 2, column: 2, label: "App", kind: "web_app" },
      { row: 3, column: 1, label: "", kind: "callback" },
    ])
  })
})

describe("a message that was edited since the caller read it", () => {
  const EDIT_SECONDS = 1_700_000_000
  const edited = () =>
    messageOf(
      fakeMessage({ id: MENU, message: "Pick one", replyMarkup: MENU_KEYBOARD, editDate: EDIT_SECONDS }),
      fakeUser(),
    )

  test("is stale though the button is unchanged, and nothing is pressed", async () => {
    fixture.client.setHistory(KEPT, edited())

    expect(await refused({})).toMatchObject({
      code: "stale",
      message: "The message changed since it was read; nothing was pressed. Read the message again.",
    })
    nothingPressed()
  })

  test("is stale when it was edited again after the edit the caller read", async () => {
    fixture.client.setHistory(KEPT, edited())

    expect(await refused({ edited: EDIT_SECONDS * 1000 - 1000 })).toMatchObject({ code: "stale" })
    nothingPressed()
  })

  test("is pressed when the mirror knew the edit", async () => {
    fixture.client.setHistory(KEPT, edited())

    await press(fixture, { ...YES, edited: EDIT_SECONDS * 1000 })

    expect(pressesOf(fixture).map(({ request }) => request.data)).toEqual([DATA])
  })

  test("is stale when the caller read it as never edited, and the mirror shows the edit afterwards", async () => {
    fixture.client.setHistory(KEPT, edited())
    await refused({})

    expect(fixture.mirror((mirror) => messageRow(mirror, KEPT, MENU))).toMatchObject({ edited: EDIT_SECONDS * 1000 })
  })

  test("a message never edited is pressed with null", async () => {
    await press(fixture, YES)

    expect(pressesOf(fixture)).toHaveLength(1)
  })
})

describe("a button that is not a callback", () => {
  test("that opens a link is refused, naming the kind", async () => {
    expect(await refused({ column: 2, label: "Site" })).toMatchObject({
      code: "invalid_argument",
      message: "This is a `url` button, not a callback; only callback buttons are pressed.",
    })
    nothingPressed()
  })

  test("that opens a web app is refused, naming the kind", async () => {
    expect(await refused({ row: 2, column: 2, label: "App" })).toMatchObject({
      code: "invalid_argument",
      message: "This is a `web_app` button, not a callback; only callback buttons are pressed.",
    })
    nothingPressed()
  })

  test("that asks for the two-step password is forbidden", async () => {
    expect(await refused({ row: 2, label: "Pay" })).toMatchObject({
      code: "forbidden",
      message: "This button asks for the account's two-step password; it is not pressed here.",
    })
    nothingPressed()
  })
})

describe("the rows of a rich message", () => {
  const HERE = Uint8Array.of(9, 9)

  beforeEach(() => {
    const rich = fakeRichMessage([{ _: "pageBlockButtonRow", buttons: [pageCallbackButton("Here", HERE)] }], {
      id: MENU,
      replyMarkup: keyboard([callbackButton("Kbd", OTHER_DATA)]),
    })
    fixture.client.setHistory(KEPT, messageOf(rich, fakeUser()))
  })

  test("are counted as a read counts them: the rich message's buttons first", async () => {
    await press(fixture, { ...YES, row: 1, label: "Here" })

    expect(pressesOf(fixture).map(({ request }) => request.data)).toEqual([HERE])
  })

  test("come before the keyboard's, whose first row is the next one", async () => {
    await press(fixture, { ...YES, row: 2, label: "Kbd" })

    expect(pressesOf(fixture).map(({ request }) => request.data)).toEqual([OTHER_DATA])
  })

  test("take the same number from a keyboard row of the plain message", async () => {
    fixture.client.setHistory(KEPT, menuMessage(MENU_KEYBOARD))

    await press(fixture, YES)

    expect(pressesOf(fixture).map(({ request }) => request.data)).toEqual([DATA])
  })

  test("are not pressed when the label is the keyboard's on the rich row", async () => {
    expect(await refused({ row: 1, label: "Kbd" })).toMatchObject({ code: "stale" })
    expect(pressesOf(fixture)).toEqual([])
  })
})
