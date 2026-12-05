import type { tl } from "@mtcute/core"
import { prefixLines } from "./from-mtcute-rich-layout"
import { listOf, orderedListOf } from "./from-mtcute-rich-lists"
import { placeholderOf } from "./from-mtcute-rich-placeholders"
import { tableOf } from "./from-mtcute-rich-table"
import {
  LINE_SEPARATOR,
  type RichText,
  UNSUPPORTED_KIND,
  joinNonEmpty,
  joinTexts,
  placeholderText,
  plainText,
  richTextOf,
} from "./from-mtcute-rich-text"

/** The text that stands for a block with no content of its own that this code can read. */
const UNSUPPORTED_BLOCK = placeholderText("Unsupported block")

const QUOTE_PREFIX = "> "
const BLOCK_SEPARATOR = "\n\n"
const CAPTION_DASH = "— "
const PUBLISHED_DATE_LENGTH = "YYYY-MM-DD".length

function heading(level: number, text: tl.TypeRichText): RichText {
  const inner = richTextOf(text)
  return inner.text === "" ? inner : joinTexts([plainText(`${"#".repeat(level)} `), inner])
}

function authorDateOf(block: tl.RawPageBlockAuthorDate): RichText {
  const author = richTextOf(block.author)
  if (!(block.publishedDate > 0)) return author
  const date = new Date(block.publishedDate * 1000).toISOString().slice(0, PUBLISHED_DATE_LENGTH)
  return joinNonEmpty([author, plainText(date)], ", ")
}

function fenced(open: string, body: RichText, close: string): RichText {
  return joinTexts([plainText(`${open}\n`), body, plainText(`\n${close}`)])
}

function quoted(body: RichText, caption: RichText): RichText {
  const lines = body.text === "" ? body : prefixLines(body, QUOTE_PREFIX, QUOTE_PREFIX)
  const credit =
    caption.text === ""
      ? caption
      : prefixLines(joinTexts([plainText(CAPTION_DASH), caption]), QUOTE_PREFIX, QUOTE_PREFIX)
  return joinNonEmpty([lines, credit], LINE_SEPARATOR)
}

/** The blocks one after the other, a blank line between them; a block with no text adds no gap. */
export function blocksOf(blocks: readonly tl.TypePageBlock[]): RichText {
  return joinNonEmpty(blocks.map(blockOf), BLOCK_SEPARATOR)
}

function detailsOf(block: tl.RawPageBlockDetails): RichText {
  return joinNonEmpty([richTextOf(block.title), blocksOf(block.blocks)], LINE_SEPARATOR)
}

function gallery(items: readonly tl.TypePageBlock[], caption: tl.TypePageCaption): RichText {
  const lines = joinNonEmpty(items.map(blockOf), LINE_SEPARATOR)
  return joinNonEmpty([lines, richTextOf(caption.text)], LINE_SEPARATOR)
}

function unsupportedBlock(): RichText {
  return plainText(UNSUPPORTED_BLOCK, [UNSUPPORTED_KIND])
}

function unknownBlock(_block: never): RichText {
  return unsupportedBlock()
}

/**
 * One block as Markdown-style text: a heading as `#`, a quote as `>`, code
 * fenced, a divider as `---`, lists and tables as lines, and a part with no
 * text as a placeholder. Lines inside a block are separated by one newline.
 * A block this code does not know is `[Unsupported block]`, never an error.
 */
export function blockOf(block: tl.TypePageBlock): RichText {
  switch (block._) {
    case "pageBlockTitle":
    case "pageBlockHeading1":
      return heading(1, block.text)
    case "pageBlockSubtitle":
    case "pageBlockHeader":
    case "pageBlockHeading2":
      return heading(2, block.text)
    case "pageBlockSubheader":
    case "pageBlockHeading3":
      return heading(3, block.text)
    case "pageBlockHeading4":
      return heading(4, block.text)
    case "pageBlockHeading5":
      return heading(5, block.text)
    case "pageBlockHeading6":
      return heading(6, block.text)
    case "pageBlockKicker":
    case "pageBlockParagraph":
    case "pageBlockFooter":
    case "pageBlockThinking":
      return richTextOf(block.text)
    case "pageBlockAuthorDate":
      return authorDateOf(block)
    case "pageBlockPreformatted":
      return fenced(`\`\`\`${block.language}`, richTextOf(block.text), "```")
    case "pageBlockMath":
      return fenced("$$", plainText(block.source), "$$")
    case "pageBlockDivider":
      return plainText("---")
    case "pageBlockAnchor":
      return plainText("")
    case "pageBlockBlockquote":
    case "pageBlockPullquote":
      return quoted(richTextOf(block.text), richTextOf(block.caption))
    case "pageBlockBlockquoteBlocks":
      return quoted(blocksOf(block.blocks), richTextOf(block.caption))
    case "pageBlockList":
      return listOf(block, blockOf)
    case "pageBlockOrderedList":
      return orderedListOf(block, blockOf)
    case "pageBlockDetails":
      return detailsOf(block)
    case "pageBlockTable":
      return tableOf(block)
    case "pageBlockCollage":
    case "pageBlockSlideshow":
      return gallery(block.items, block.caption)
    case "pageBlockCover":
      return blockOf(block.cover)
    case "pageBlockPhoto":
    case "pageBlockVideo":
    case "pageBlockAudio":
    case "pageBlockDocument":
    case "pageBlockMap":
    case "inputPageBlockMap":
    case "pageBlockEmbed":
    case "pageBlockEmbedPost":
    case "pageBlockChannel":
    case "pageBlockRelatedArticles":
    case "pageBlockButtonRow":
      return placeholderOf(block)
    case "pageBlockUnsupported":
      return unsupportedBlock()
    default:
      return unknownBlock(block)
  }
}
