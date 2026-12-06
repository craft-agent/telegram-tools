import type { Message, tl } from "@mtcute/core"
import type { RichButton } from "./from-mtcute-rich-text"
import { richOf } from "./from-mtcute-rich"
import { readOrNull } from "./from-mtcute-parts"
import type { ButtonInfo, ButtonKind } from "./mirror-input"

/** A button with the raw type a press needs; `info` is all a reader ever sees. */
export type PressableButton = { info: ButtonInfo; type: tl.TypeInlineButtonType }

function unknownButtonType(_type: never): ButtonKind {
  return "unsupported"
}

/** What a button does when pressed, as the tools name it; a type this code does not know is `unsupported`. */
export function kindOf(type: tl.TypeInlineButtonType): ButtonKind {
  switch (type._) {
    case "inlineButtonTypeCallback":
      return type.requiresPassword ? "callback_password" : "callback"
    case "inlineButtonTypeUrl":
      return "url"
    case "inlineButtonTypeWebView":
      return "web_app"
    case "inlineButtonTypeUrlAuth":
    case "inputInlineButtonTypeUrlAuth":
      return "login"
    case "inlineButtonTypeSwitchInline":
      return "switch_inline"
    case "inlineButtonTypeGame":
      return "game"
    case "inlineButtonTypeBuy":
      return "buy"
    case "inlineButtonTypeUserProfile":
    case "inputInlineButtonTypeUserProfile":
      return "user_profile"
    case "inlineButtonTypeCopy":
      return "copy"
    case "inlineButtonTypeDisabled":
      return "disabled"
    default:
      return unknownButtonType(type)
  }
}

function infoOf(row: number, column: number, button: RichButton): ButtonInfo {
  const info: ButtonInfo = { row, column, label: button.label, kind: kindOf(button.type) }
  if (button.type._ === "inlineButtonTypeUrl") info.url = button.type.url
  return info
}

/** The rows of the message's attached inline keyboard; a reply keyboard, a hide and a force-reply give none. */
function keyboardRowsOf(message: Message): RichButton[][] {
  const markup = readOrNull(() => message.markup)
  if (markup?.type !== "inline") return []
  return markup.buttons.map((row) => row.map((button) => ({ label: button.text, type: button.type })))
}

/**
 * The inline buttons of a message with the raw type of each, for a press: a
 * rich message's buttons first, in reading order, then the attached
 * keyboard's. Rows count from 1 in that order, columns from 1 in a row; an
 * empty row takes no number. `rich` is the message's rich content when the
 * caller already converted it.
 */
export function inlineButtonsOf(message: Message, rich = richOf(message)): PressableButton[] {
  const buttons: PressableButton[] = []
  let row = 0
  for (const cells of [...(rich?.buttons ?? []), ...keyboardRowsOf(message)]) {
    if (cells.length === 0) continue
    row += 1
    cells.forEach((button, index) => buttons.push({ info: infoOf(row, index + 1, button), type: button.type }))
  }
  return buttons
}

/** The inline buttons of a message as a reader sees them; empty when it has none. */
export function buttonsOf(message: Message, rich = richOf(message)): ButtonInfo[] {
  return inlineButtonsOf(message, rich).map((button) => button.info)
}
