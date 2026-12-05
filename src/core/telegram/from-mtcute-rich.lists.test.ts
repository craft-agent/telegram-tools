import { describe, expect, test } from "bun:test"
import type { tl } from "@mtcute/core"
import { link, paragraph, paragraphOf, plain, richOfBlocks } from "./from-mtcute-rich.testing"
import { richContentOf } from "./from-mtcute-rich"

function items(...texts: string[]): tl.RawPageListOrderedItemText[] {
  return texts.map((text) => ({ _: "pageListOrderedItemText", text: plain(text) }))
}

function body(...blocks: tl.TypePageBlock[]): string | null {
  return richContentOf(richOfBlocks(...blocks)).body
}

function slice(text: string | null, entity: { offset: number; length: number } | undefined): string {
  return (text ?? "").slice(entity?.offset, (entity?.offset ?? 0) + (entity?.length ?? 0))
}

describe("richContentOf lists", () => {
  test("an ordered list counts from 1 by default and from start when given", () => {
    expect(body({ _: "pageBlockOrderedList", items: items("a", "b") })).toBe("1. a\n2. b")
    expect(body({ _: "pageBlockOrderedList", start: 5, items: items("a", "b") })).toBe("5. a\n6. b")
  })

  test("a reversed list counts down, from start or from the item count", () => {
    expect(body({ _: "pageBlockOrderedList", reversed: true, start: 3, items: items("a", "b", "c") })).toBe(
      "3. a\n2. b\n1. c",
    )
    expect(body({ _: "pageBlockOrderedList", reversed: true, items: items("a", "b") })).toBe("2. a\n1. b")
  })

  test("an item's num is its marker and its value restarts the count", () => {
    const list: tl.RawPageBlockOrderedList = {
      _: "pageBlockOrderedList",
      items: [
        { _: "pageListOrderedItemText", num: "a)", text: plain("x") },
        { _: "pageListOrderedItemText", value: 10, text: plain("y") },
        { _: "pageListOrderedItemText", text: plain("z"), checkbox: true, checked: true },
      ],
    }
    expect(body(list)).toBe("a). x\n10. y\n11. [x] z")
  })

  test("nested lists indent by the marker's width", () => {
    const inner: tl.RawPageBlockList = {
      _: "pageBlockList",
      items: [
        { _: "pageListItemText", text: plain("child 1") },
        { _: "pageListItemText", text: plain("child 2"), checkbox: true },
      ],
    }
    const list: tl.RawPageBlockOrderedList = {
      _: "pageBlockOrderedList",
      items: [
        { _: "pageListOrderedItemBlocks", blocks: [paragraph("parent"), inner] },
        { _: "pageListOrderedItemText", text: plain("sibling") },
      ],
    }
    expect(body(list)).toBe("1. parent\n   - child 1\n   - [ ] child 2\n2. sibling")
  })

  test("a block item of several paragraphs has no blank line between them", () => {
    const list: tl.RawPageBlockList = {
      _: "pageBlockList",
      items: [{ _: "pageListItemBlocks", blocks: [paragraph("a"), paragraph("b")] }],
    }
    expect(body(list)).toBe("- a\n  b")
  })

  test("a link in a list item points into the final text", () => {
    const list: tl.RawPageBlockList = {
      _: "pageBlockList",
      items: [
        { _: "pageListItemText", text: plain("one") },
        {
          _: "pageListItemBlocks",
          checkbox: true,
          blocks: [paragraphOf(plain("two "), link("link", "https://example.test/l")), paragraph("tail")],
        },
      ],
    }
    const { body: text, entities } = richContentOf(richOfBlocks(paragraph("head"), list))
    expect(text).toBe("head\n\n- one\n- [ ] two link\n  tail")
    expect(entities).toHaveLength(1)
    expect(slice(text, entities[0])).toBe("link")
  })
})

describe("richContentOf quotes", () => {
  test("every line is prefixed and the caption is a line of its own", () => {
    const quote: tl.RawPageBlockBlockquote = {
      _: "pageBlockBlockquote",
      text: plain("one\n\ntwo"),
      caption: plain("Ann"),
    }
    expect(body(quote)).toBe("> one\n>\n> two\n> — Ann")
    expect(body({ _: "pageBlockPullquote", text: plain("x"), caption: { _: "textEmpty" } })).toBe("> x")
  })

  test("a quote of blocks prefixes every line of every block", () => {
    const quote: tl.RawPageBlockBlockquoteBlocks = {
      _: "pageBlockBlockquoteBlocks",
      blocks: [paragraph("a\nb"), paragraph("c")],
      caption: { _: "textEmpty" },
    }
    expect(body(quote)).toBe("> a\n> b\n>\n> c")
  })

  test("an entity in a quoted line points into the final text, one over a line break grows", () => {
    const quote: tl.RawPageBlockBlockquote = {
      _: "pageBlockBlockquote",
      text: {
        _: "textConcat",
        texts: [
          plain("first\n"),
          link("see\nthis", "https://example.test/s"),
          plain("\nlast "),
          link("end", "https://example.test/e"),
        ],
      },
      caption: plain("Ann"),
    }
    const { body: text, entities } = richContentOf(richOfBlocks(paragraph("pre"), quote))
    expect(text).toBe("pre\n\n> first\n> see\n> this\n> last end\n> — Ann")
    expect(entities.map((entity) => slice(text, entity))).toEqual(["see\n> this", "end"])
  })

  test("a quote around a list item keeps the entity right", () => {
    const quote: tl.RawPageBlockBlockquoteBlocks = {
      _: "pageBlockBlockquoteBlocks",
      blocks: [
        {
          _: "pageBlockList",
          items: [
            {
              _: "pageListItemText",
              text: { _: "textConcat", texts: [plain("go "), link("now", "https://example.test/n")] },
            },
          ],
        },
      ],
      caption: { _: "textEmpty" },
    }
    const { body: text, entities } = richContentOf(richOfBlocks(quote))
    expect(text).toBe("> - go now")
    expect(slice(text, entities[0])).toBe("now")
  })
})
