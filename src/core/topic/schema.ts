import { z } from "zod"
import { accountArgument } from "../chat/schema"
import { TOPIC_TITLE_MAX_UNITS } from "../telegram/service-requests"

/** The input schema for `telegram_topic_create`. */
export const input = z.object({
  account: accountArgument,
  chat: z
    .string()
    .describe(
      "The chat id, from `telegram_chat_read`, such as -1001234567890. A chat with topics (`forum`): a forum supergroup or a bot with threads. A name, username or phone number is not a chat.",
    ),
  title: z
    .string()
    .optional()
    .describe(
      `The topic's title. Leave it out in a bot's chat to let the bot name the topic, as the apps do for a new chat; a supergroup's topic needs one. Surrounding blank space is trimmed, and what is left is 1 to ${TOPIC_TITLE_MAX_UNITS} characters.`,
    ),
})

/** The output schema for `telegram_topic_create`. */
export const output = z.object({
  chat: z.string().describe("The chat the topic was created in."),
  topic: z
    .number()
    .int()
    .optional()
    .describe(
      "The new topic's id, to pass as `topic` to `telegram_message_send` or `telegram_file_send`; absent only with `duplicate`, when it is not known.",
    ),
  duplicate: z
    .literal(true)
    .optional()
    .describe(
      "Set when Telegram had already received this same call: the topic was created once and must not be created again.",
    ),
  note: z.string().describe("What the result means."),
})

/** What the tool returns. */
export type TopicCreateOutput = z.input<typeof output>
