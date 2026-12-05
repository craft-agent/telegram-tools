import type { tl } from "@mtcute/core"
import { prefixLines } from "./from-mtcute-rich-layout"
import { LINE_SEPARATOR, type RichText, joinNonEmpty, joinTexts, plainText, richTextOf } from "./from-mtcute-rich-text"

/** How a list turns one of its child blocks into text. */
export type BlockRenderer = (block: tl.TypePageBlock) => RichText

const BULLET = "- "
const CHECKED_BOX = "[x]"
const EMPTY_BOX = "[ ]"

type Item = tl.TypePageListItem | tl.TypePageListOrderedItem

function contentOf(item: Item, render: BlockRenderer): RichText {
  switch (item._) {
    case "pageListItemText":
    case "pageListOrderedItemText":
      return richTextOf(item.text)
    case "pageListItemBlocks":
    case "pageListOrderedItemBlocks":
      return joinNonEmpty(item.blocks.map(render), LINE_SEPARATOR)
  }
}

function itemOf(item: Item, marker: string, render: BlockRenderer): RichText {
  const box = item.checkbox ? plainText(item.checked ? CHECKED_BOX : EMPTY_BOX) : plainText("")
  const line = joinNonEmpty([box, contentOf(item, render)], " ")
  return prefixLines(line, marker, " ".repeat(marker.length))
}

/** An unordered list: one `- ` line per item, a task item with `[x]` or `[ ]` after the dash. */
export function listOf(block: tl.RawPageBlockList, render: BlockRenderer): RichText {
  return joinTexts(
    block.items.map((item) => itemOf(item, BULLET, render)),
    LINE_SEPARATOR,
  )
}

/**
 * An ordered list. An item's own `num` is its marker; else its `value`, else
 * a counter that starts at `start` (an HTML list's default: 1, or the item
 * count when `reversed`) and moves by one per item, down when `reversed`.
 */
export function orderedListOf(block: tl.RawPageBlockOrderedList, render: BlockRenderer): RichText {
  const step = block.reversed ? -1 : 1
  let counter = block.start ?? (block.reversed ? block.items.length : 1)
  const items = block.items.map((item) => {
    const number = item.value ?? counter
    counter = number + step
    return itemOf(item, `${item.num ?? number}. `, render)
  })
  return joinTexts(items, LINE_SEPARATOR)
}
