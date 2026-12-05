import { tl, type Long } from "@mtcute/core"
import { randomLong } from "@mtcute/core/utils.js"
import { IMPLICIT_TOPIC_TITLE, type CreateTopicParams, type CreateTopicResult } from "./service-requests"
import type { ServiceCall } from "./service-server"
import { errorLabel } from "./sync-outcome"
import { viaTelegram } from "./sync-request-calls"
import { cancelled } from "./sync-request-errors"
import { parseCreateTopicParams } from "./sync-request-params"
import type { RequestQueue } from "./sync-request-queue"
import { callOnce, handOver, record, type SendContext } from "./sync-send"
import { checkTopicCreatable, createdTopicId } from "./sync-send-mirror"
import {
  isRandomIdDuplicate,
  sendFailureOf,
  sentMessageOf,
  uncertainSend,
  type OutcomeWords,
} from "./sync-send-outcome"
import { readFullSent } from "./sync-send-record"

/**
 * The words of a topic's creation errors. `CHAT_ADMIN_REQUIRED` is already a
 * refusal to write (see `FORBIDDEN_ERRORS`); `BOT_FORUM_CREATE_FORBIDDEN`, a
 * bot that lets users create no topics, only means that for a creation.
 */
export const CREATE_WORDS: OutcomeWords = {
  uncertain: "The topic may have been created",
  nothing: "nothing was created",
  limited: "Telegram is limiting this account",
  refused: "Telegram refused to create the topic",
  forbidden: "Telegram does not let this account create topics here",
  notFound: "Telegram has no such chat",
  forbiddenNames: ["BOT_FORUM_CREATE_FORBIDDEN"],
  invalid: [{ names: ["TOPIC_TITLE_EMPTY"], what: "Telegram refused the title" }],
}

/** What a `RANDOM_ID_DUPLICATE` answer gives: the topic's id when the mirror has it. */
function duplicateResult(ctx: SendContext, params: CreateTopicParams, startedAt: number): CreateTopicResult {
  let topic: number | undefined
  try {
    topic = createdTopicId(ctx.mirror, params.chat, params.title, startedAt)
  } catch (error) {
    ctx.settings.log(`create topic: the mirror could not be searched (${errorLabel(error)})`)
  }
  return topic === undefined ? { duplicate: true } : { topic, duplicate: true }
}

/**
 * What an accepted response gives: the id of the service message that opens
 * the topic, which is the topic's. A response without it leaves the outcome
 * open, and so does the short form, which Telegram gives a text only.
 */
function acceptedResult(ctx: SendContext, response: tl.TypeUpdates, randomId: Long): CreateTopicResult {
  handOver(ctx, response, "create topic")
  const created = sentMessageOf(response, randomId)
  if (created?.form !== "full") throw uncertainSend("Telegram's answer did not name the topic", CREATE_WORDS)
  record(ctx, () => readFullSent(created, ctx.settings.channels))
  return { topic: created.id }
}

/** Checks the creation against the mirror, then asks for it once. See `createTopicRequest`. */
async function createTopic(
  ctx: SendContext,
  call: ServiceCall,
  signal: AbortSignal,
  params: CreateTopicParams,
): Promise<CreateTopicResult> {
  checkTopicCreatable(ctx.mirror, params)
  const peer = await viaTelegram(ctx, call, "create topic", () => ctx.client.resolvePeer(Number(params.chat)))
  if (signal.aborted) throw cancelled()

  // Generated once: the call is never repeated by the package, and a delivery mtcute repeats carries the same bytes.
  const randomId = randomLong()
  const request: tl.messages.RawCreateForumTopicRequest = {
    _: "messages.createForumTopic",
    peer,
    title: params.title ?? IMPLICIT_TOPIC_TITLE,
    randomId,
    ...(params.title === undefined ? { titleMissing: true } : {}),
  }
  const startedAt = ctx.settings.now()
  const response = await callOnce<tl.TypeUpdates | undefined>(
    ctx,
    signal,
    "create topic",
    (options) => ctx.client.call(request, options),
    (error, trouble) => (isRandomIdDuplicate(error) ? undefined : sendFailureOf(error, trouble, CREATE_WORDS)),
  )
  return response === undefined ? duplicateResult(ctx, params, startedAt) : acceptedResult(ctx, response, randomId)
}

/**
 * Answers a `create_topic` request: one forum topic in a chat the mirror lists
 * as having topics, created through one low-level call with one `random_id`
 * the way a text is sent, and its opening service message recorded in the
 * mirror as Telegram returned it. Checked against the mirror first, and
 * failing as `forbidden`, `invalid_argument` or `not_found` with nothing
 * created (see `checkTopicCreatable`). The outcome is never guessed: see
 * `sendFailureOf`, which speaks in `CREATE_WORDS`. Creations run one at a time
 * through `queue`, which the sends share.
 */
export function createTopicRequest(
  ctx: SendContext,
  queue: RequestQueue,
  raw: unknown,
  call: ServiceCall,
): Promise<CreateTopicResult> {
  const params = parseCreateTopicParams(raw)
  const signal = AbortSignal.any([call.signal, ctx.signal])
  return queue.run(signal, () => createTopic(ctx, call, signal, params))
}
