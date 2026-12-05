import { existingChat, requireChatId } from "../chat/chat-rows"
import { chatFact } from "../chat/facts"
import { refuseExcludedChats } from "../chat/excluded"
import { ToolError } from "../errors"
import { chatTargets } from "../message/action-targets"
import { SEND_TIMEOUT_MS } from "../message/constants"
import { pickPaths, readMirror } from "../open"
import { callService } from "../telegram/service"
import {
  type CreateTopicParams,
  type CreateTopicResult,
  SERVICE_REQUESTS,
  TOPIC_TITLE_MAX_UNITS,
} from "../telegram/service-requests"
import { UNKNOWN_LISTED_CHAT_MESSAGE } from "../telegram/sync-request-calls"
import { defineTool } from "../tool"
import {
  TOPIC_CREATE_TOOL_ID,
  TOPIC_CREATED_NOTE,
  TOPIC_DUPLICATE_NOTE,
  TOPIC_DUPLICATE_UNKNOWN_NOTE,
} from "./constants"
import { input, output, type TopicCreateOutput } from "./schema"

/**
 * The title as it will be sent: trimmed, and then not blank and at most
 * `TOPIC_TITLE_MAX_UNITS` UTF-16 units, as Telegram counts; else
 * `invalid_argument`. Absent stays absent.
 */
function checkedTitle(title: string | undefined): string | undefined {
  if (title === undefined) return undefined
  const trimmed = title.trim()
  if (trimmed === "") {
    throw new ToolError("invalid_argument", "title is blank; give the topic's title, or leave it out in a bot's chat.")
  }
  if (trimmed.length > TOPIC_TITLE_MAX_UNITS) {
    throw new ToolError(
      "invalid_argument",
      `title is ${trimmed.length} characters after trimming; at most ${TOPIC_TITLE_MAX_UNITS}. Shorten it.`,
    )
  }
  return trimmed
}

/** The result of a topic Telegram created, or had already received: the topic's id when the service gave it. */
function topicResult(chat: string, created: CreateTopicResult): TopicCreateOutput {
  const result: TopicCreateOutput = { chat, note: TOPIC_CREATED_NOTE }
  if (created.topic !== undefined) result.topic = created.topic
  if (created.duplicate) {
    result.duplicate = true
    result.note = created.topic === undefined ? TOPIC_DUPLICATE_UNKNOWN_NOTE : TOPIC_DUPLICATE_NOTE
  }
  return result
}

/** The `telegram_topic_create` tool definition. */
export const telegramTopicCreate = defineTool({
  id: TOPIC_CREATE_TOOL_ID,
  title: "Create a topic",
  description: [
    "Creates one topic in a chat with topics by id (`forum` in `telegram_chat_read`: a forum supergroup or a bot with threads) and returns its id, to pass as `topic` to `telegram_message_send` or `telegram_file_send`.",
    `\`title\` is 1 to ${TOPIC_TITLE_MAX_UNITS} characters, surrounding blank space trimmed; a bot's chat takes the topic without one, for the bot to name, as the apps do for a new chat, and a supergroup's topic needs one.`,
    "To write in an existing topic, use its id from `telegram_chat_read` `topics` instead of creating one.",
    "Needs the sync service running.",
    "A failure `uncertain` means the topic may have been created: check `telegram_chat_read` `topics` before creating it again. `duplicate` means an earlier delivery of this same call had already created it: it exists once, and it must not be created again.",
    "A failure `forbidden` means the bot or the group does not let the user create topics.",
  ].join(" "),
  intent: "About to create a topic",
  toolset: "sends",
  class: "add",
  input,
  output,
  gate(args, ctx) {
    refuseExcludedChats(ctx, [args.chat], () => new ToolError("not_found", UNKNOWN_LISTED_CHAT_MESSAGE))
  },
  async describe(args, ctx) {
    const title = checkedTitle(args.title)
    const chat = requireChatId(args.chat, TOPIC_CREATE_TOOL_ID)
    const paths = await pickPaths(ctx, args.account)
    const row = readMirror(paths, (mirror) => existingChat(mirror, chat))
    return {
      ...(row.name !== null && {
        headline: { text: "About to create a topic in {chat}", values: { chat: row.name } },
      }),
      facts: [chatFact(row.kind)],
      ...(title !== undefined && { text: { label: "Topic title", body: title } }),
    }
  },
  targets: (args, ctx) => chatTargets(TOPIC_CREATE_TOOL_ID, args, ctx),
  async execute(args, ctx): Promise<TopicCreateOutput> {
    const chat = requireChatId(args.chat, TOPIC_CREATE_TOOL_ID)
    const title = checkedTitle(args.title)
    const paths = await pickPaths(ctx, args.account)
    const params: CreateTopicParams = { chat, ...(title !== undefined && { title }) }
    const created = await callService<CreateTopicResult>(paths.socket, SERVICE_REQUESTS.createTopic, params, {
      effect: "write",
      signal: ctx.signal,
      timeoutMs: SEND_TIMEOUT_MS,
    })
    return topicResult(chat, created)
  },
})
