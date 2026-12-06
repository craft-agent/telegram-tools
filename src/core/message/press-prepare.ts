import { readList } from "../chat/message-rows"
import { ToolError } from "../errors"
import { notCallbackButton, passwordButton } from "../telegram/action-checks"
import type { Mirror } from "../telegram/mirror"
import type { ButtonInfo } from "../telegram/mirror-input"
import type { PressParams } from "../telegram/service-requests"
import { findAnyMessage, type LiveTarget } from "./own"

/** The place of a button in its message, as a refusal says it. */
function placeText({ row, column }: Pick<PressParams, "row" | "column">): string {
  return `row ${row}, column ${column}`
}

/** The message a press is aimed at, with the buttons the mirror stores for it (`stored` is the column as it is, empty for none) and the one at the place named. */
export type PressTarget = LiveTarget & { stored: string; button: ButtonInfo }

/**
 * The message a press is aimed at and its button at `place`, as the mirror has
 * them. The message is checked as for any action; a message whose buttons the
 * mirror does not hold, or has none at that place, is `stale`: the caller must
 * read the message again. No error carries a label.
 */
export function findPressTarget(
  mirror: Mirror,
  chatId: string,
  id: number,
  place: Pick<PressParams, "row" | "column">,
): PressTarget {
  const target = findAnyMessage(mirror, chatId, id, "press")
  const row = mirror.prepare("SELECT buttons FROM messages WHERE chat = ? AND id = ?").get(chatId, id) as
    { buttons: string | null } | undefined
  const stored = row?.buttons ?? ""
  const button = readList<ButtonInfo>(stored).find((one) => one.row === place.row && one.column === place.column)
  if (!button) {
    throw new ToolError(
      "stale",
      `The message has no button at ${placeText(place)} as the mirror has it; read the message again.`,
    )
  }
  return { ...target, stored, button }
}

/**
 * Refuses a press the service would refuse, so that no request is made: a
 * button whose label differs from `params.label` is `stale`, a
 * `callback_password` button is `forbidden` (it asks for the account's
 * two-step password), and any other kind but `callback` is `invalid_argument`
 * naming the kind.
 */
export function checkPressable(button: ButtonInfo, params: Pick<PressParams, "row" | "column" | "label">): void {
  if (button.label !== params.label) {
    throw new ToolError(
      "stale",
      `The button at ${placeText(params)} reads differently as the mirror has it; read the message again.`,
    )
  }
  if (button.kind === "callback_password") {
    throw passwordButton()
  }
  if (button.kind !== "callback") {
    throw notCallbackButton(button.kind)
  }
}
