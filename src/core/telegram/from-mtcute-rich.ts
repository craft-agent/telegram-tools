import type { Message, tl } from "@mtcute/core"
import { blocksOf } from "./from-mtcute-rich-blocks"
import type { RichButton } from "./from-mtcute-rich-text"
import type { EntityInfo } from "./mirror-input"

/**
 * A rich message as the mirror stores it: Markdown-style text, its entities,
 * the kinds of content left out and its buttons as rows in reading order.
 */
export type RichContent = { body: string | null; entities: EntityInfo[]; leftOut: string[]; buttons: RichButton[][] }

/** The entities that still cover a character once the text is cut to `length`, cut to it. */
function clipped(entities: readonly EntityInfo[], length: number): EntityInfo[] {
  return entities
    .filter((entity) => entity.offset < length)
    .map((entity) => ({ ...entity, length: Math.min(entity.length, length - entity.offset) }))
}

/**
 * A rich message as Markdown-style text. Blocks are separated by a blank
 * line; trailing whitespace is trimmed, and `body` is null when nothing is
 * left. Entity offsets are UTF-16 offsets into `body`. `rtl` and `part` are
 * ignored.
 */
export function richContentOf(rich: tl.TypeRichMessage): RichContent {
  const { text, entities, leftOut, buttons } = blocksOf(rich.blocks)
  const body = text.trimEnd()
  if (body === "") return { body: null, entities: [], leftOut, buttons }
  return { body, entities: clipped(entities, body.length), leftOut, buttons }
}

/** The rich message of a message, converted; null when the message has none. */
export function richOf(message: Message): RichContent | null {
  const { raw } = message
  if (raw._ !== "message" || !raw.richMessage) return null
  return richContentOf(raw.richMessage)
}
