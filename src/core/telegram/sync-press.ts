import type { Message, tl } from "@mtcute/core"
import { ToolError } from "../errors"
import { ACTION_PAST, PASSWORD_BUTTON_TEXT } from "./action-checks"
import { markedId } from "./from-mtcute-parts"
import { inTransaction } from "./mirror"
import type { PressParams, PressResult } from "./service-requests"
import type { ServiceCall } from "./service-server"
import { performAction, recordAction, resolveChatPeer, runAction, type ActionContext } from "./sync-action"
import { anyMessageOf } from "./sync-action-mirror"
import { MESSAGE_GONE, type ActionRefusals, type ActionWords } from "./sync-action-outcome"
import { writing } from "./sync-ending"
import { readMessage, writeMessage } from "./sync-message"
import { pressableButton } from "./sync-press-button"
import { viaTelegram } from "./sync-request-calls"
import { cancelled } from "./sync-request-errors"
import { parsePressParams } from "./sync-request-params"
import type { RequestQueue } from "./sync-request-queue"
import type { SyncTelegram } from "./sync-telegram"

/** What the press works with; the sync requests' context holds all of it. */
export type PressContext = ActionContext & { client: Pick<SyncTelegram, "getMessages"> }

/** How long a bot is given to answer a press: Telegram's own wait for it is a few seconds, and past this the call is abandoned as `uncertain`. */
const BOT_ANSWER_TIMEOUT_MS = 15_000

const PRESS_WORDS: ActionWords = {
  name: "press",
  gerund: "pressing",
  past: ACTION_PAST.press,
  untouched: `nothing was ${ACTION_PAST.press}`,
}

/**
 * How a failed press is told. A press has no `already`. `BOT_RESPONSE_TIMEOUT`
 * is the bot not answering in time: it may have acted on the press, so it is
 * `uncertain`. `DATA_INVALID` is the bot no longer taking this button's data.
 */
const PRESS_REFUSALS: ActionRefusals = {
  words: PRESS_WORDS,
  already: [],
  uncertain: ["BOT_RESPONSE_TIMEOUT"],
  named: [
    MESSAGE_GONE,
    { names: ["DATA_INVALID"], code: "stale", what: "The bot no longer takes this button" },
    {
      names: ["PASSWORD_MISSING", "PASSWORD_HASH_INVALID"],
      code: "forbidden",
      what: PASSWORD_BUTTON_TEXT,
    },
  ],
}

/** Message `id` of `chat` taken from Telegram again; `not_found` when Telegram has none, or none in this chat. */
async function freshMessage(
  ctx: PressContext,
  call: ServiceCall,
  signal: AbortSignal,
  { chat, id }: PressParams,
): Promise<Message> {
  const [message] = await viaTelegram(ctx, call, "press", () => ctx.client.getMessages(Number(chat), id))
  if (signal.aborted) throw cancelled()
  // Telegram numbers the messages of private chats and basic groups together; the chat the caller named is the one that counts.
  if (!message || markedId(message.raw.peerId) !== chat) {
    throw new ToolError("not_found", `${MESSAGE_GONE.what}; ${PRESS_WORDS.untouched}.`)
  }
  return message
}

/**
 * Stores the message as Telegram has it now in one transaction, the way a
 * received one is stored, so that the mirror's buttons are current whatever
 * the press does. It never fails the press: a message that cannot be read is
 * left for the gap filling, and a mirror that cannot be written stops the
 * service once the answer has been written.
 */
function recordFresh(ctx: PressContext, message: Message): void {
  const { mirror, settings } = ctx
  recordAction(ctx, "press", () => {
    const read = readMessage(message, settings.channels)
    if (!read) return
    const ingest = { now: settings.now(), keepDisappearing: settings.keepDisappearing }
    writing(() => inTransaction(mirror, () => writeMessage(mirror, ingest, read, settings.channels)))
  })
}

/** What the bot answered, as the press result gives it: each part only when the bot gave it. */
function resultOf(
  { id, row, column }: PressParams,
  label: string,
  answer: tl.messages.TypeBotCallbackAnswer | undefined,
): PressResult {
  const { message, alert, url } = answer ?? {}
  return {
    id,
    row,
    column,
    label,
    ...(message === undefined ? {} : { message }),
    ...(alert ? { alert: true as const } : {}),
    ...(url === undefined ? {} : { url }),
  }
}

/** Checks the press against the mirror and the message as Telegram has it now, then asks for it once. See `pressRequest`. */
async function pressButton(
  ctx: PressContext,
  call: ServiceCall,
  signal: AbortSignal,
  params: PressParams,
): Promise<PressResult> {
  anyMessageOf(ctx.mirror, params.chat, params.id, PRESS_WORDS)
  const peer = await resolveChatPeer(ctx, call, signal, "press", params.chat)
  const fresh = await freshMessage(ctx, call, signal, params)
  recordFresh(ctx, fresh)
  if ((fresh.editDate?.getTime() ?? null) !== params.edited) {
    throw new ToolError(
      "stale",
      `The message changed since it was read; ${PRESS_WORDS.untouched}. Read the message again.`,
    )
  }
  const { info, data } = pressableButton(fresh, params)

  const request: tl.messages.RawGetBotCallbackAnswerRequest = {
    _: "messages.getBotCallbackAnswer",
    peer,
    msgId: params.id,
    data,
  }
  const answer = await performAction(ctx, signal, PRESS_REFUSALS, request, { timeout: BOT_ANSWER_TIMEOUT_MS })
  return resultOf(params, info.label, answer)
}

/**
 * Answers a `press` request: one callback button of a message of any author,
 * in a chat the mirror lists and the message is in, pressed through one
 * low-level call. The message is taken from Telegram again right before, and
 * stored in the mirror, so that the button is looked for as it is now: one
 * that is gone, or reads differently from the label the caller gave, is
 * `stale`, and any kind but `callback` is refused, with nothing sent (see
 * `pressableButton`). The bot's answer is returned, and nothing else is
 * recorded. The outcome is never guessed: see `actionFailureOf`. Presses run
 * one at a time through `queue`, which the sends share.
 */
export function pressRequest(
  ctx: PressContext,
  queue: RequestQueue,
  raw: unknown,
  call: ServiceCall,
): Promise<PressResult> {
  return runAction(ctx, queue, raw, call, parsePressParams, (params, signal) => pressButton(ctx, call, signal, params))
}
