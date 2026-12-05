import { Long, type tl } from "@mtcute/core"

/** Plain rich text. */
export function plain(text: string): tl.RawTextPlain {
  return { _: "textPlain", text }
}

/** A link around plain text. */
export function link(text: string, url: string): tl.RawTextUrl {
  return { _: "textUrl", text: plain(text), url, webpageId: Long.ZERO }
}

/** A paragraph of plain text. */
export function paragraph(text: string): tl.RawPageBlockParagraph {
  return { _: "pageBlockParagraph", text: plain(text) }
}

/** A paragraph of the given rich text. */
export function paragraphOf(...texts: tl.TypeRichText[]): tl.RawPageBlockParagraph {
  return { _: "pageBlockParagraph", text: { _: "textConcat", texts } }
}

/** A caption with plain text and no credit. */
export function caption(text: string, credit = ""): tl.RawPageCaption {
  return { _: "pageCaption", text: plain(text), credit: plain(credit) }
}

/** A link button with the given label. */
export function pageButton(label: string): tl.RawPageButton {
  return { _: "pageButton", text: plain(label), type: { _: "inlineButtonTypeUrl", url: "https://example.test" } }
}

/** A rich message of the blocks. */
export function richOfBlocks(...blocks: tl.TypePageBlock[]): tl.RawRichMessage {
  return { _: "richMessage", blocks, photos: [], documents: [] }
}

/** A table cell of plain text. */
export function cell(text: string, colspan?: number): tl.RawPageTableCell {
  return { _: "pageTableCell", text: plain(text), colspan }
}

/** A table row. */
export function row(...cells: tl.RawPageTableCell[]): tl.RawPageTableRow {
  return { _: "pageTableRow", cells }
}

/** A table of rows of plain cells. */
export function table(rows: tl.RawPageTableRow[], title = ""): tl.RawPageBlockTable {
  return { _: "pageBlockTable", title: plain(title), rows }
}
