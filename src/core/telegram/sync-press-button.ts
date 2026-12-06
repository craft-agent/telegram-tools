import type { Message } from "@mtcute/core"
import { ToolError } from "../errors"
import { ACTION_PAST, notCallbackButton, passwordButton } from "./action-checks"
import { inlineButtonsOf } from "./from-mtcute-buttons"
import type { ButtonInfo } from "./mirror-input"
import type { PressParams } from "./service-requests"

/** The button a press goes to: what a reader sees of it, and the data the bot is asked with. */
export type PressTarget = { info: ButtonInfo; data: Uint8Array }

/**
 * The button of `message` at the row and column the caller names, when it is
 * the one they read and one that can be pressed. A button that is gone, or
 * whose label differs from `label`, is `stale`: a bot edits its buttons, and a
 * press must never land on another one. Only a `callback` is pressed:
 * `callback_password` is `forbidden` (it asks for the account's two-step
 * password), and any other kind is `invalid_argument` naming the kind. No error
 * carries a label.
 */
export function pressableButton(
  message: Message,
  { row, column, label }: Pick<PressParams, "row" | "column" | "label">,
): PressTarget {
  const place = `row ${row}, column ${column}`
  const nothing = `nothing was ${ACTION_PAST.press}`
  const button = inlineButtonsOf(message).find(({ info }) => info.row === row && info.column === column)
  if (!button)
    throw new ToolError("stale", `The message no longer has a button at ${place}; ${nothing}. Read the message again.`)
  const { info, type } = button
  if (info.label !== label) {
    throw new ToolError("stale", `The button at ${place} now reads differently; ${nothing}. Read the message again.`)
  }
  if (info.kind === "callback_password") {
    throw passwordButton()
  }
  if (info.kind !== "callback" || type._ !== "inlineButtonTypeCallback") {
    throw notCallbackButton(info.kind)
  }
  return { info, data: type.data }
}
