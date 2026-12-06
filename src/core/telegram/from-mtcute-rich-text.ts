import type { tl } from "@mtcute/core"
import type { EntityInfo } from "./mirror-input"

/** The kind named for content of a type this code does not know. */
export const UNSUPPORTED_KIND = "unsupported"

/** The kind named for a button, inline or in a row. */
export const BUTTON_KIND = "button"

/** The kind named for an inline image. */
const IMAGE_KIND = "image"

/** What separates the lines of one block. */
export const LINE_SEPARATOR = "\n"

/** One button of a rich message: its label and what it does when pressed. */
export type RichButton = { label: string; type: tl.TypeInlineButtonType }

/**
 * Text converted from a rich message, its entities (UTF-16 offsets into
 * `text`), the kinds left out and the buttons it renders, as rows in reading order.
 */
export type RichText = { text: string; entities: EntityInfo[]; leftOut: string[]; buttons: RichButton[][] }

/** An entity before it is given the span of the text it covers. */
type EntityKind = Omit<EntityInfo, "offset" | "length">

const keepText = (plain: string): string => plain

/** Text with no entities. */
export function plainText(text: string, leftOut: string[] = [], buttons: RichButton[][] = []): RichText {
  return { text, entities: [], leftOut, buttons }
}

/** The kinds of every list, each once, in the order they were first seen. */
export function mergeKinds(lists: readonly (readonly string[])[]): string[] {
  return [...new Set(lists.flat())]
}

/** The entities moved `by` characters later. */
export function shifted(entities: readonly EntityInfo[], by: number): EntityInfo[] {
  return entities.map((entity) => ({ ...entity, offset: entity.offset + by }))
}

/** The parts one after the other with `separator` between them; empty parts keep their place. */
export function joinTexts(parts: readonly RichText[], separator = ""): RichText {
  let text = ""
  const entities: EntityInfo[] = []
  parts.forEach((part, index) => {
    if (index > 0) text += separator
    entities.push(...shifted(part.entities, text.length))
    text += part.text
  })
  return {
    text,
    entities,
    leftOut: mergeKinds(parts.map((part) => part.leftOut)),
    buttons: parts.flatMap((part) => part.buttons),
  }
}

/** Like `joinTexts`, but a part with no text adds no separator; the kinds it left out and its buttons are kept. */
export function joinNonEmpty(parts: readonly RichText[], separator: string): RichText {
  const joined = joinTexts(
    parts.filter((part) => part.text !== ""),
    separator,
  )
  return {
    ...joined,
    leftOut: mergeKinds(parts.map((part) => part.leftOut)),
    buttons: parts.flatMap((part) => part.buttons),
  }
}

/** `[Label]`, or `[Label: detail]` when there is a detail. */
export function placeholderText(label: string, detail = ""): string {
  return detail === "" ? `[${label}]` : `[${label}: ${detail}]`
}

function linked(inner: RichText, kind: EntityKind | null): RichText {
  if (!kind || inner.text.length === 0) return inner
  return { ...inner, entities: [{ ...kind, offset: 0, length: inner.text.length }, ...inner.entities] }
}

function buttonOf(label: RichText, type: tl.TypeInlineButtonType): RichText {
  return plainText(placeholderText("Button", label.text), mergeKinds([[BUTTON_KIND], label.leftOut]), [
    [{ label: label.text, type }],
  ])
}

function convert(rich: tl.TypeRichText, escape: (plain: string) => string): RichText {
  const inner = (next: tl.TypeRichText) => convert(next, escape)
  switch (rich._) {
    case "textEmpty":
      return plainText("")
    case "textPlain":
      return plainText(escape(rich.text))
    case "textConcat":
      return joinTexts(rich.texts.map(inner))
    case "textBold":
    case "textItalic":
    case "textUnderline":
    case "textStrike":
    case "textFixed":
    case "textSubscript":
    case "textSuperscript":
    case "textMarked":
    case "textSpoiler":
    case "textAnchor":
    case "textMention":
    case "textHashtag":
    case "textBotCommand":
    case "textCashtag":
    case "textAutoUrl":
    case "textAutoEmail":
    case "textAutoPhone":
    case "textBankCard":
    case "textTonAddress":
    case "textPhone":
    case "textDate":
    case "textDiff":
      return inner(rich.text)
    case "textUrl":
      return linked(inner(rich.text), rich.url ? { type: "text_link", url: rich.url } : null)
    case "textEmail":
      return linked(inner(rich.text), rich.email ? { type: "text_link", url: `mailto:${rich.email}` } : null)
    case "textMentionName":
      return linked(inner(rich.text), { type: "text_mention", user: String(rich.userId) })
    case "textMath":
      return plainText(`$${escape(rich.source)}$`)
    case "textCustomEmoji":
      return plainText(escape(rich.alt))
    case "textImage":
      return plainText(placeholderText("Image"), [IMAGE_KIND])
    case "textButton":
      return buttonOf(inner(rich.text), rich.type)
    default:
      return unknownText(rich)
  }
}

/** The text of a constructor this code does not know: nothing, and `unsupported` is left out. */
function unknownText(_rich: never): RichText {
  return plainText("", [UNSUPPORTED_KIND])
}

/**
 * A rich text as Markdown-style plain text. Bold, italics and the other
 * marks are left unmarked; links and mentions become entities. An inline
 * image or button is a bracketed placeholder and its kind is left out.
 * `escape` is applied to every literal string before offsets are computed,
 * so the entities stay right when a caller escapes characters.
 */
export function richTextOf(rich: tl.TypeRichText, escape: (plain: string) => string = keepText): RichText {
  return convert(rich, escape)
}
