import type { Message, tl } from "@mtcute/core"
import { channelPeer, fakeMessage, fakeSupergroup, fakeUser, messageOf, userPeer } from "./fake-telegram.testing"
import { plain } from "./from-mtcute-rich.testing"
import { storeMessage } from "./ingest-messages"
import type { ButtonInfo } from "./mirror-input"
import { messageInput, messageRow } from "./mirror.testing"
import type { PressResult } from "./service-requests"
import { askWrite, seedActionChats } from "./sync-action.testing"
import type { FakeSend } from "./sync-client-send.testing"
import { FORUM, KEPT } from "./sync-requests.testing"
import { START_MS, type SyncFixture } from "./sync.testing"

/** A message of a bot in `KEPT`, which the mirror holds with buttons that are out of date, and one in `FORUM`. */
export const MENU = 50
export const MENU_IN_FORUM = 51

/** The callback data of the buttons the tests press, which no result or mirror may carry. */
export const DATA = Uint8Array.of(0x73, 0x65, 0x63, 0x72, 0x65, 0x74)
export const OTHER_DATA = Uint8Array.of(0x6f, 0x74, 0x68, 0x65, 0x72)

/** What the mirror shows of `MENU` before a press takes it again. */
const OLD_BUTTONS: ButtonInfo[] = [{ row: 1, column: 1, label: "Old", kind: "callback" }]

/** An inline keyboard button of `type`. */
export function keyboardButton(label: string, type: tl.TypeInlineButtonType): tl.RawKeyboardInlineButton {
  return { _: "keyboardInlineButton", text: label, type }
}

/** A callback button with `data`; one that asks for the two-step password when `requiresPassword`. */
export function callbackButton(label: string, data = DATA, requiresPassword?: boolean): tl.RawKeyboardInlineButton {
  return keyboardButton(label, {
    _: "inlineButtonTypeCallback",
    data,
    ...(requiresPassword ? { requiresPassword } : {}),
  })
}

/** A callback button of a rich message, with `data`. */
export function pageCallbackButton(label: string, data = DATA): tl.RawPageButton {
  return { _: "pageButton", text: plain(label), type: { _: "inlineButtonTypeCallback", data } }
}

/** An inline keyboard of rows of buttons. */
export function keyboard(...rows: tl.RawKeyboardInlineButton[][]): tl.RawReplyInlineMarkup {
  return { _: "replyInlineMarkup", rows: rows.map((buttons) => ({ _: "keyboardInlineButtonRow", buttons })) }
}

/** A link a button of the menu carries. */
export const SITE = "https://example.test/go"

/** The keyboard of `MENU` as Telegram has it now: a callback and a link, a callback that asks for the password and a web app, and a callback with no label. */
export const MENU_KEYBOARD = keyboard(
  [callbackButton("Yes"), keyboardButton("Site", { _: "inlineButtonTypeUrl", url: SITE })],
  [callbackButton("Pay", OTHER_DATA, true), keyboardButton("App", { _: "inlineButtonTypeWebView", url: SITE })],
  [callbackButton("", OTHER_DATA)],
)

/** The message `id` of `KEPT` as Telegram brings it, with `replyMarkup`. */
export function menuMessage(replyMarkup: tl.TypeReplyMarkup | undefined, id = MENU): Message {
  return messageOf(fakeMessage({ id, message: "Pick one", replyMarkup }), fakeUser())
}

/** The message `MENU_IN_FORUM` of `FORUM` as Telegram brings it, with `replyMarkup`. */
export function forumMenuMessage(replyMarkup: tl.TypeReplyMarkup): Message {
  const raw = fakeMessage({ id: MENU_IN_FORUM, peerId: channelPeer(), fromId: userPeer(), replyMarkup })
  return messageOf(raw, fakeUser(), fakeSupergroup({ forum: true }))
}

/** Lists the action tests' chats, with a bot's message in `KEPT` and one in `FORUM` whose buttons the mirror has out of date. */
export function seedPressChats(fixture: SyncFixture): void {
  seedActionChats(fixture)
  fixture.seed((mirror) => {
    const ingest = { now: START_MS, keepDisappearing: false }
    for (const [chat, id] of [
      [KEPT, MENU],
      [FORUM, MENU_IN_FORUM],
    ] as const) {
      storeMessage(mirror, ingest, messageInput({ chat, id, body: "Pick one", buttons: OLD_BUTTONS }))
    }
  })
}

/** Asks the running service to press `params`. */
export function press(
  fixture: SyncFixture,
  params: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<PressResult> {
  return askWrite<PressResult>(fixture, "press", params, signal)
}

/** The calls the service made to press a button, with the options it made them with. */
export function pressesOf(fixture: SyncFixture): FakeSend<tl.messages.RawGetBotCallbackAnswerRequest>[] {
  return fixture.client.argsOf("call") as FakeSend<tl.messages.RawGetBotCallbackAnswerRequest>[]
}

/** What a bot answers a press with; nothing but a note that it was heard by default. */
export function botAnswer(
  overrides: Partial<Omit<tl.messages.RawBotCallbackAnswer, "_">> = {},
): tl.messages.RawBotCallbackAnswer {
  return { _: "messages.botCallbackAnswer", cacheTime: 0, ...overrides }
}

/** The buttons the mirror stores for message `id` of `chat`: null when it has none. */
export function buttonsStored(fixture: SyncFixture, chat: string, id: number): ButtonInfo[] | null {
  const { buttons } = fixture.mirror((mirror) => messageRow(mirror, chat, id)) ?? {}
  return typeof buttons === "string" ? (JSON.parse(buttons) as ButtonInfo[]) : null
}
