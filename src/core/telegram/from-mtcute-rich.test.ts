import { describe, expect, test } from "bun:test"
import { Long, type tl } from "@mtcute/core"
import { fakeChannel, fakeMessage, messageOf } from "./fake-telegram.testing"
import {
  caption,
  cell,
  link,
  pageButton,
  paragraph,
  paragraphOf,
  plain,
  richOfBlocks,
  row,
  table,
} from "./from-mtcute-rich.testing"
import { richContentOf, richOf } from "./from-mtcute-rich"

const id = Long.fromNumber(5_000_000_001)

describe("richContentOf", () => {
  test("a heading, a table, a task list and a photo become the expected text", () => {
    const rich = richOfBlocks(
      { _: "pageBlockHeader", text: plain("比較") },
      table([row(cell("案"), cell("費用")), row(cell("A"), cell("10万")), row(cell("B"), cell("8万"))]),
      {
        _: "pageBlockList",
        items: [
          { _: "pageListItemText", checkbox: true, checked: true, text: plain("見積もり取得") },
          { _: "pageListItemText", checkbox: true, text: plain("承認") },
        ],
      },
      { _: "pageBlockPhoto", photoId: id, caption: caption("構成図") },
    )
    expect(richContentOf(rich)).toEqual({
      body: "## 比較\n\n| 案 | 費用 |\n| --- | --- |\n| A | 10万 |\n| B | 8万 |\n\n- [x] 見積もり取得\n- [ ] 承認\n\n[Photo: 構成図]",
      entities: [],
      leftOut: ["photo"],
      buttons: [],
    })
  })

  test("headings use their level", () => {
    const rich = richOfBlocks(
      { _: "pageBlockTitle", text: plain("t") },
      { _: "pageBlockSubtitle", text: plain("s") },
      { _: "pageBlockSubheader", text: plain("h3") },
      { _: "pageBlockHeading4", text: plain("h4") },
      { _: "pageBlockHeading6", text: plain("h6") },
    )
    expect(richContentOf(rich).body).toBe("# t\n\n## s\n\n### h3\n\n#### h4\n\n###### h6")
  })

  test("a block with no text adds no gap and an empty message has no body", () => {
    const rich = richOfBlocks(paragraph("a"), { _: "pageBlockAnchor", name: "x" }, paragraph(""), paragraph("b"))
    expect(richContentOf(rich).body).toBe("a\n\nb")
    expect(richContentOf(richOfBlocks())).toEqual({ body: null, entities: [], leftOut: [], buttons: [] })
    expect(richContentOf(richOfBlocks(paragraph("  \n")))).toEqual({
      body: null,
      entities: [],
      leftOut: [],
      buttons: [],
    })
  })

  test("an author and the date of publication", () => {
    const rich = richOfBlocks({ _: "pageBlockAuthorDate", author: plain("Ann"), publishedDate: 1_767_225_600 })
    expect(richContentOf(rich).body).toBe("Ann, 2026-01-01")
    expect(richContentOf(richOfBlocks({ _: "pageBlockAuthorDate", author: plain("Ann"), publishedDate: 0 })).body).toBe(
      "Ann",
    )
  })

  test("code is fenced with its language and math between $$", () => {
    const rich = richOfBlocks(
      { _: "pageBlockPreformatted", text: plain("let a = 1"), language: "ts" },
      { _: "pageBlockMath", source: "x^2" },
      { _: "pageBlockDivider" },
    )
    expect(richContentOf(rich).body).toBe("```ts\nlet a = 1\n```\n\n$$\nx^2\n$$\n\n---")
  })

  test("details are the title and then the blocks", () => {
    const rich = richOfBlocks({
      _: "pageBlockDetails",
      title: plain("More"),
      blocks: [paragraph("one"), paragraph("two")],
    })
    expect(richContentOf(rich).body).toBe("More\none\n\ntwo")
  })

  test("a collage lists its items and then its caption", () => {
    const rich = richOfBlocks({
      _: "pageBlockCollage",
      items: [
        { _: "pageBlockPhoto", photoId: id, caption: caption("") },
        { _: "pageBlockVideo", videoId: id, caption: caption("") },
      ],
      caption: caption("Set"),
    })
    expect(richContentOf(rich)).toEqual({
      body: "[Photo]\n[Video]\nSet",
      entities: [],
      leftOut: ["photo", "video"],
      buttons: [],
    })
  })

  test("blocks with no text are placeholders and name what was left out", () => {
    const rich = richOfBlocks(
      { _: "pageBlockAudio", audioId: id, caption: caption("Song", "Band") },
      { _: "pageBlockDocument", documentId: id, caption: caption("") },
      {
        _: "pageBlockMap",
        geo: { _: "geoPoint", long: 1.5, lat: 2.5, accessHash: id },
        zoom: 14,
        w: 100,
        h: 100,
        caption: caption("Here"),
      },
      { _: "pageBlockEmbed", url: "https://example.test/e", html: "<b>x</b>", caption: caption("Clip") },
      { _: "pageBlockEmbed", caption: caption("") },
      {
        _: "pageBlockEmbedPost",
        url: "https://example.test/p",
        webpageId: id,
        authorPhotoId: id,
        author: "Bob",
        date: 1,
        blocks: [paragraph("hidden")],
        caption: caption(""),
      },
      { _: "pageBlockChannel", channel: fakeChannel() },
      { _: "pageBlockRelatedArticles", title: plain("Read"), articles: [] },
      {
        _: "pageBlockButtonRow",
        buttons: [pageButton("Yes"), pageButton(""), pageButton("No")],
      },
    )
    expect(richContentOf(rich)).toEqual({
      body: [
        "[Audio: Song — Band]",
        "[Document]",
        "[Map: Here]",
        "[Embed: https://example.test/e — Clip]",
        "[Embed]",
        "[Post: https://example.test/p]",
        "[Channel: Example Channel]",
        "[Related articles: Read]",
        "[Buttons: Yes, No]",
      ].join("\n\n"),
      entities: [],
      leftOut: ["audio", "document", "map", "embed", "post", "channel", "related_articles", "button"],
      buttons: [["Yes", "", "No"].map((label) => ({ label, type: pageButton(label).type }))],
    })
  })

  test("a cover is its block", () => {
    const rich = richOfBlocks({
      _: "pageBlockCover",
      cover: { _: "pageBlockPhoto", photoId: id, caption: caption("") },
    })
    expect(richContentOf(rich).body).toBe("[Photo]")
  })

  test("an unknown block is unsupported, not an error", () => {
    const unknown = { _: "pageBlockFuture" } as unknown as tl.TypePageBlock
    expect(richContentOf(richOfBlocks(paragraph("a"), unknown, { _: "pageBlockUnsupported" }))).toEqual({
      body: "a\n\n[Unsupported block]\n\n[Unsupported block]",
      entities: [],
      leftOut: ["unsupported"],
      buttons: [],
    })
  })

  test("kinds from text and from blocks are merged once, in order", () => {
    const rich = richOfBlocks(
      paragraphOf({ _: "textImage", documentId: id, w: 1, h: 1 }),
      { _: "pageBlockPhoto", photoId: id, caption: caption("") },
      paragraphOf({ _: "textImage", documentId: id, w: 1, h: 1 }),
    )
    expect(richContentOf(rich).leftOut).toEqual(["image", "photo"])
  })

  test("a link in a paragraph keeps its offset in the whole body and a trailing one is clipped", () => {
    const rich = richOfBlocks(
      paragraph("héllo 🙂"),
      paragraphOf(plain("see "), link("this", "https://example.test/a"), plain("\n\n")),
    )
    expect(richContentOf(rich)).toEqual({
      body: "héllo 🙂\n\nsee this",
      entities: [{ type: "text_link", offset: 14, length: 4, url: "https://example.test/a" }],
      leftOut: [],
      buttons: [],
    })
  })
})

describe("richOf", () => {
  test("a message without a rich message has none", () => {
    expect(richOf(messageOf(fakeMessage()))).toBeNull()
  })

  test("a message with one is converted from the raw message", () => {
    const richMessage = richOfBlocks({ _: "pageBlockHeader", text: plain("Hi") }, table([row(cell("a"))]))
    expect(richOf(messageOf(fakeMessage({ richMessage })))).toEqual({
      body: "## Hi\n\n| a |\n| --- |",
      entities: [],
      leftOut: [],
      buttons: [],
    })
  })
})
