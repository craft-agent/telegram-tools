import { describe, expect, test } from "bun:test"
import { Long, type tl } from "@mtcute/core"
import { link, pageButton, plain } from "./from-mtcute-rich.testing"
import { richTextOf } from "./from-mtcute-rich-text"

function concat(...texts: tl.TypeRichText[]): tl.RawTextConcat {
  return { _: "textConcat", texts }
}

describe("richTextOf", () => {
  test("empty text is empty and plain text is itself", () => {
    expect(richTextOf({ _: "textEmpty" })).toEqual({ text: "", entities: [], leftOut: [], buttons: [] })
    expect(richTextOf(plain("a"))).toEqual({ text: "a", entities: [], leftOut: [], buttons: [] })
  })

  test("marks leave the text alone", () => {
    const marked: tl.TypeRichText = {
      _: "textBold",
      text: { _: "textItalic", text: { _: "textStrike", text: plain("kept") } },
    }
    expect(richTextOf(marked)).toEqual({ text: "kept", entities: [], leftOut: [], buttons: [] })
  })

  test("a phone number is only what is visible", () => {
    const phone: tl.TypeRichText = { _: "textPhone", text: plain("call me"), phone: "+15550100" }
    expect(richTextOf(phone).text).toBe("call me")
  })

  test("entities of nested parts get the right offsets", () => {
    const rich = concat(plain("go "), link("here", "https://example.test/a"), plain(" and "), {
      _: "textMentionName",
      text: plain("Ann"),
      userId: 77,
    })
    expect(richTextOf(rich)).toEqual({
      text: "go here and Ann",
      entities: [
        { type: "text_link", offset: 3, length: 4, url: "https://example.test/a" },
        { type: "text_mention", offset: 12, length: 3, user: "77" },
      ],
      leftOut: [],
      buttons: [],
    })
  })

  test("a link inside a link keeps both, the outer one first", () => {
    const rich = link("x", "https://example.test/o")
    rich.text = concat(plain("a"), link("b", "https://example.test/i"))
    expect(richTextOf(rich).entities).toEqual([
      { type: "text_link", offset: 0, length: 2, url: "https://example.test/o" },
      { type: "text_link", offset: 1, length: 1, url: "https://example.test/i" },
    ])
  })

  test("an entity with no text or no target is never emitted", () => {
    expect(richTextOf(link("", "https://example.test/a")).entities).toEqual([])
    expect(richTextOf(link("a", "")).entities).toEqual([])
    expect(richTextOf({ _: "textEmail", text: plain(""), email: "a@example.test" }).entities).toEqual([])
    expect(richTextOf({ _: "textMentionName", text: { _: "textEmpty" }, userId: 1 }).entities).toEqual([])
  })

  test("an email is a mailto link", () => {
    expect(richTextOf({ _: "textEmail", text: plain("write"), email: "a@example.test" })).toEqual({
      text: "write",
      entities: [{ type: "text_link", offset: 0, length: 5, url: "mailto:a@example.test" }],
      leftOut: [],
      buttons: [],
    })
  })

  test("math is between dollars and its source is escaped", () => {
    expect(richTextOf({ _: "textMath", source: "a|b" }, (text) => text.replace("|", "\\|")).text).toBe("$a\\|b$")
  })

  test("a custom emoji is its alt and a diff its new side", () => {
    const emoji: tl.TypeRichText = { _: "textCustomEmoji", documentId: Long.fromNumber(5), alt: "🙂" }
    expect(richTextOf(emoji).text).toBe("🙂")
    expect(richTextOf({ _: "textDiff", text: plain("new"), oldText: plain("old") }).text).toBe("new")
  })

  test("escape applies to literals before offsets, brackets stay unescaped", () => {
    const escape = (text: string) => text.replaceAll("|", "\\|")
    const rich = concat(plain("a|b "), link("c", "https://example.test/c"), {
      _: "textImage",
      documentId: Long.ZERO,
      w: 1,
      h: 1,
    })
    expect(richTextOf(rich, escape)).toEqual({
      text: "a\\|b c[Image]",
      entities: [{ type: "text_link", offset: 5, length: 1, url: "https://example.test/c" }],
      leftOut: ["image"],
      buttons: [],
    })
  })

  test("a button is a placeholder with its label and drops the label's entities", () => {
    const button = (text: tl.TypeRichText): tl.TypeRichText => ({
      _: "textButton",
      text,
      type: pageButton("").type,
    })
    expect(richTextOf(button(link("Open", "https://example.test/o")))).toEqual({
      text: "[Button: Open]",
      entities: [],
      leftOut: ["button"],
      buttons: [[{ label: "Open", type: pageButton("").type }]],
    })
    expect(richTextOf(button({ _: "textEmpty" })).text).toBe("[Button]")
  })

  test("each kind left out is named once, in the order seen", () => {
    const image: tl.TypeRichText = { _: "textImage", documentId: Long.ZERO, w: 1, h: 1 }
    const unknown = { _: "textFutureThing" } as unknown as tl.TypeRichText
    expect(richTextOf(concat(unknown, image, unknown, image)).leftOut).toEqual(["unsupported", "image"])
  })

  test("an unknown constructor is unsupported, not an error", () => {
    const unknown = { _: "textFutureThing", text: plain("x") } as unknown as tl.TypeRichText
    expect(richTextOf(unknown)).toEqual({ text: "", entities: [], leftOut: ["unsupported"], buttons: [] })
  })
})
