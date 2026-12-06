import { describe, expect, test } from "bun:test"
import type { tl } from "@mtcute/core"
import { fakeMessage, fakeRichMessage, messageOf } from "./fake-telegram.testing"
import { buttonsOf, inlineButtonsOf, kindOf } from "./from-mtcute-buttons"
import { pageButton, paragraphOf, plain } from "./from-mtcute-rich.testing"
import type { ButtonKind } from "./mirror-input"

const SECRET = "secret-callback-data"
const DATA = new TextEncoder().encode(SECRET)
const URL_TARGET = "https://example.test/go"

const callback: tl.TypeInlineButtonType = { _: "inlineButtonTypeCallback", data: DATA }
const urlType: tl.TypeInlineButtonType = { _: "inlineButtonTypeUrl", url: URL_TARGET }

function keyboardButton(text: string, type: tl.TypeInlineButtonType): tl.RawKeyboardInlineButton {
  return { _: "keyboardInlineButton", text, type }
}

function inlineMarkup(...rows: tl.RawKeyboardInlineButton[][]): tl.RawReplyInlineMarkup {
  return {
    _: "replyInlineMarkup",
    rows: rows.map((buttons) => ({ _: "keyboardInlineButtonRow", buttons })),
  }
}

describe("buttonsOf an inline keyboard", () => {
  test("numbers rows and columns from 1 and names each kind", () => {
    const replyMarkup = inlineMarkup(
      [keyboardButton("Yes", callback), keyboardButton("Site", urlType)],
      [keyboardButton("Pay", { _: "inlineButtonTypeCallback", requiresPassword: true, data: DATA })],
    )
    expect(buttonsOf(messageOf(fakeMessage({ replyMarkup })))).toEqual([
      { row: 1, column: 1, label: "Yes", kind: "callback" },
      { row: 1, column: 2, label: "Site", kind: "url", url: URL_TARGET },
      { row: 2, column: 1, label: "Pay", kind: "callback_password" },
    ])
  })

  test("never keeps callback data", () => {
    const replyMarkup = inlineMarkup([keyboardButton("Yes", callback)])
    const json = JSON.stringify(buttonsOf(messageOf(fakeMessage({ replyMarkup }))))
    expect(json).not.toContain(SECRET)
    expect(json).not.toContain(String(DATA[0]))
  })

  test("skips an empty row without consuming its number", () => {
    const replyMarkup = inlineMarkup([], [keyboardButton("A", callback)])
    expect(buttonsOf(messageOf(fakeMessage({ replyMarkup })))).toEqual([
      { row: 1, column: 1, label: "A", kind: "callback" },
    ])
  })

  test("a reply keyboard and a message without markup give none", () => {
    const replyMarkup: tl.TypeReplyMarkup = {
      _: "replyKeyboardMarkup",
      rows: [
        { _: "keyboardButtonRow", buttons: [{ _: "keyboardButton", text: "Menu", type: { _: "buttonTypeDefault" } }] },
      ],
    }
    expect(buttonsOf(messageOf(fakeMessage({ replyMarkup })))).toEqual([])
    expect(buttonsOf(messageOf(fakeMessage()))).toEqual([])
  })

  test("keeps the raw type for a press", () => {
    const replyMarkup = inlineMarkup([keyboardButton("Yes", callback)])
    const [button] = inlineButtonsOf(messageOf(fakeMessage({ replyMarkup })))
    expect(button?.type).toEqual(callback)
  })
})

describe("kindOf", () => {
  const cases: [tl.TypeInlineButtonType, ButtonKind][] = [
    [callback, "callback"],
    [{ _: "inlineButtonTypeCallback", requiresPassword: true, data: DATA }, "callback_password"],
    [urlType, "url"],
    [{ _: "inlineButtonTypeWebView", url: URL_TARGET }, "web_app"],
    [{ _: "inlineButtonTypeUrlAuth", url: URL_TARGET, buttonId: 1 }, "login"],
    [{ _: "inputInlineButtonTypeUrlAuth", url: URL_TARGET }, "login"],
    [{ _: "inlineButtonTypeSwitchInline", query: "q" }, "switch_inline"],
    [{ _: "inlineButtonTypeGame" }, "game"],
    [{ _: "inlineButtonTypeBuy" }, "buy"],
    [{ _: "inlineButtonTypeUserProfile", userId: 5 }, "user_profile"],
    [{ _: "inlineButtonTypeCopy", copyText: "text" }, "copy"],
    [{ _: "inlineButtonTypeDisabled" }, "disabled"],
    [{ _: "inlineButtonTypeFuture" } as unknown as tl.TypeInlineButtonType, "unsupported"],
  ]

  test.each(cases)("%o is %s", (type, kind) => {
    expect(kindOf(type)).toBe(kind)
  })

  test("only a plain link keeps its url", () => {
    const rows = [[keyboardButton("Web", { _: "inlineButtonTypeWebView", url: URL_TARGET })]]
    const replyMarkup = inlineMarkup(...rows)
    expect(JSON.stringify(buttonsOf(messageOf(fakeMessage({ replyMarkup }))))).not.toContain(URL_TARGET)
  })
})

describe("buttonsOf a rich message", () => {
  const inline = (label: string): tl.TypeRichText => ({ _: "textButton", text: plain(label), type: callback })

  test("lists the rich rows in reading order, then the keyboard", () => {
    const raw = fakeRichMessage(
      [
        { _: "pageBlockButtonRow", buttons: [pageButton("One"), pageButton("Two")] },
        paragraphOf(plain("Pick "), inline("Here")),
      ],
      { replyMarkup: inlineMarkup([keyboardButton("Kbd", callback)]) },
    )
    expect(buttonsOf(messageOf(raw))).toEqual([
      { row: 1, column: 1, label: "One", kind: "url", url: "https://example.test" },
      { row: 1, column: 2, label: "Two", kind: "url", url: "https://example.test" },
      { row: 2, column: 1, label: "Here", kind: "callback" },
      { row: 3, column: 1, label: "Kbd", kind: "callback" },
    ])
  })

  test("finds a row nested in a details block", () => {
    const raw = fakeRichMessage([
      {
        _: "pageBlockDetails",
        open: true,
        blocks: [{ _: "pageBlockButtonRow", buttons: [pageButton("Inner")] }],
        title: plain("More"),
      },
    ])
    expect(buttonsOf(messageOf(raw))).toMatchObject([{ row: 1, column: 1, label: "Inner" }])
  })

  test("keeps a button with an empty label", () => {
    const raw = fakeRichMessage([{ _: "pageBlockButtonRow", buttons: [pageButton(""), pageButton("B")] }])
    expect(buttonsOf(messageOf(raw))).toMatchObject([
      { row: 1, column: 1, label: "" },
      { row: 1, column: 2, label: "B" },
    ])
  })
})
