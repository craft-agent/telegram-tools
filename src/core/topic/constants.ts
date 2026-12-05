/** The ID of the tool that creates one topic in a chat with topics. */
export const TOPIC_CREATE_TOOL_ID = "telegram_topic_create"

/** Said by a result for a topic Telegram created. */
export const TOPIC_CREATED_NOTE = "The topic was created. Send to it with `telegram_message_send` and this `topic`."

/** Said by a result for a topic Telegram had already received, when its id is known. */
export const TOPIC_DUPLICATE_NOTE =
  "An earlier delivery of this same call had already created the topic, so only one exists. Do not create it again; send to it with `telegram_message_send` and this `topic`."

/** Said by a result for a topic Telegram had already received, when the mirror does not know which it was. */
export const TOPIC_DUPLICATE_UNKNOWN_NOTE =
  "An earlier delivery of this same call had already created the topic, so only one exists. Do not create it again. Its id is not known yet; `telegram_chat_read` `topics` shows it once the service receives it."
