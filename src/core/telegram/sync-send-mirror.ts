import { ToolError } from "../errors"
import type { Mirror } from "./mirror"
import type { CreateTopicParams, SendParams, SentFile } from "./service-requests"
import { listedChat } from "./sync-request-calls"

/** How long before a call started a message of the user's still counts as that call's own delivery, in milliseconds. */
const DUPLICATE_LOOKBACK_MS = 60_000

/** Whether the mirror has message `id` of `chat`; a message deleted for everyone has no row. */
function hasMessage(mirror: Mirror, chat: string, id: number): boolean {
  return mirror.prepare("SELECT 1 FROM messages WHERE chat = ? AND id = ?").get(chat, id) !== undefined
}

/**
 * Refuses a send that the mirror shows cannot succeed, before anything is
 * sent. The chat must be one the mirror lists (`not_found`); one the account
 * left, or knows it cannot write in, is `forbidden`. A topic needs a forum
 * (`invalid_argument`); a closed topic is left to Telegram, since an admin may
 * still post there. A reply to a message the mirror lacks is `not_found`, but
 * only in a chat the mirror keeps: of any other it holds no messages, and
 * Telegram decides.
 */
export function checkSendable(
  mirror: Mirror,
  { chat, topic, reply_to }: Pick<SendParams, "chat" | "topic" | "reply_to">,
): void {
  const row = listedChat(mirror, chat)
  if (row.left) throw new ToolError("forbidden", "You are no longer in this chat; nothing was sent.")
  if (row.can_send === 0) throw new ToolError("forbidden", "You cannot write in this chat; nothing was sent.")
  if (topic !== undefined && !row.forum) {
    throw new ToolError("invalid_argument", "This chat has no topics; nothing was sent.")
  }
  if (reply_to !== undefined && row.followed && !hasMessage(mirror, chat, reply_to)) {
    throw new ToolError("not_found", `No message ${reply_to} in this chat to reply to; nothing was sent.`)
  }
}

/**
 * Refuses a topic that the mirror shows cannot be created, before anything is
 * sent. The chat must be one the mirror lists (`not_found`); one the account
 * left, or knows it cannot write in, is `forbidden`. It must have topics, and
 * only a bot's chat takes a topic without a title (`invalid_argument`).
 */
export function checkTopicCreatable(mirror: Mirror, { chat, title }: CreateTopicParams): void {
  const row = listedChat(mirror, chat)
  if (row.left) throw new ToolError("forbidden", "You are no longer in this chat; nothing was created.")
  if (row.can_send === 0) throw new ToolError("forbidden", "You cannot write in this chat; nothing was created.")
  if (!row.forum) throw new ToolError("invalid_argument", "This chat has no topics; nothing was created.")
  if (title === undefined && row.kind !== "bot") {
    throw new ToolError("invalid_argument", "A topic here needs a title; nothing was created.")
  }
}

/**
 * The id of the topic an earlier delivery of a topic's creation left in the
 * mirror: the only topic of `chat` with exactly this `title` (null for a bot's
 * topic created without one) updated since a minute before the call began
 * (`startedAt`, in milliseconds). Undefined when the mirror has none, or has
 * several that it cannot tell apart.
 */
export function createdTopicId(
  mirror: Mirror,
  chat: string,
  title: string | undefined,
  startedAt: number,
): number | undefined {
  const rows = mirror
    .prepare("SELECT id FROM topics WHERE chat = ? AND title IS ? AND updated >= ? LIMIT 2")
    .all(chat, title ?? null, startedAt - DUPLICATE_LOOKBACK_MS) as { id: number }[]
  return rows.length === 1 ? rows[0]!.id : undefined
}

/**
 * The send with the topic of the message it replies to, when it names a reply
 * and no topic: the topic header then keeps the reply in its topic, as the
 * apps send it. Only a message the mirror holds names its topic; one of the
 * General topic, or one the mirror lacks, leaves the send as it is.
 */
export function withReplyTopic<Params extends Pick<SendParams, "chat" | "topic" | "reply_to">>(
  mirror: Mirror,
  params: Params,
): Params {
  if (params.topic !== undefined || params.reply_to === undefined) return params
  const row = mirror
    .prepare("SELECT topic FROM messages WHERE chat = ? AND id = ?")
    .get(params.chat, params.reply_to) as { topic: number | null } | undefined
  return row?.topic == null ? params : { ...params, topic: row.topic }
}

/**
 * The id of the message an earlier delivery of a send left in the mirror: the
 * only message the user sent in `chat` with exactly this `text` since a minute
 * before the call began (`startedAt`, in milliseconds). Undefined when the
 * mirror has none, or has several that it cannot tell apart.
 */
export function deliveredId(mirror: Mirror, chat: string, text: string, startedAt: number): number | undefined {
  const rows = mirror
    .prepare("SELECT id FROM messages WHERE chat = ? AND from_me = 1 AND body = ? AND ts >= ? LIMIT 2")
    .all(chat, text, startedAt - DUPLICATE_LOOKBACK_MS) as { id: number }[]
  return rows.length === 1 ? rows[0]!.id : undefined
}

/** A file a send carried, as the mirror records it. */
export type FileFacts = { name: string; size: number }

/**
 * The ids of the messages an earlier delivery of a file send left in the
 * mirror, by file name, in the order of `files`: of each file the only message
 * the user sent in `chat` carrying a file of that name and size since a minute
 * before the call began (`startedAt`, in milliseconds). A file is left out
 * when the mirror has none or several, or when another file of the send has
 * the same name and size, since the messages cannot be told apart.
 */
export function deliveredFileIds(
  mirror: Mirror,
  chat: string,
  files: readonly FileFacts[],
  startedAt: number,
): SentFile[] {
  const query = mirror.prepare(
    `SELECT id FROM messages WHERE chat = ? AND from_me = 1 AND ts >= ?
       AND json_extract(media, '$.name') = ? AND json_extract(media, '$.size') = ? LIMIT 2`,
  )
  const delivered: SentFile[] = []
  for (const { name, size } of files) {
    if (files.filter((other) => other.name === name && other.size === size).length > 1) continue
    const rows = query.all(chat, startedAt - DUPLICATE_LOOKBACK_MS, name, size) as { id: number }[]
    if (rows.length === 1) delivered.push({ id: rows[0]!.id, name })
  }
  return delivered
}
