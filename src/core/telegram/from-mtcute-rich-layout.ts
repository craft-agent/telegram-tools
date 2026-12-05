import { LINE_SEPARATOR, type RichText } from "./from-mtcute-rich-text"
import type { EntityInfo } from "./mirror-input"

/** The prefix a line gets; a line with no text keeps it without its trailing spaces. */
function prefixOf(prefix: string, line: string): string {
  return line === "" ? prefix.trimEnd() : prefix
}

/**
 * The text with `first` before its first line and `rest` before every other
 * line. An entity keeps pointing at the same characters: a prefix inserted
 * inside it makes it longer, one inserted right after it stays outside.
 */
export function prefixLines(text: RichText, first: string, rest: string): RichText {
  const lines = text.text.split(LINE_SEPARATOR)
  const starts: number[] = []
  const prefixes = lines.map((line, index) => prefixOf(index === 0 ? first : rest, line))
  let start = 0
  for (const line of lines) {
    starts.push(start)
    start += line.length + LINE_SEPARATOR.length
  }

  const insertedBefore = (position: number, includesStart: boolean): number =>
    prefixes.reduce((sum, prefix, index) => {
      const lineStart = starts[index] ?? 0
      return (includesStart ? lineStart <= position : lineStart < position) ? sum + prefix.length : sum
    }, 0)

  const entities = text.entities.map((entity): EntityInfo => {
    const begin = entity.offset + insertedBefore(entity.offset, true)
    const end = entity.offset + entity.length + insertedBefore(entity.offset + entity.length, false)
    return { ...entity, offset: begin, length: end - begin }
  })
  const prefixed = lines.map((line, index) => `${prefixes[index]}${line}`).join(LINE_SEPARATOR)
  return { ...text, text: prefixed, entities }
}
