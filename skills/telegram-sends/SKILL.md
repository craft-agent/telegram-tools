---
name: telegram-sends
description: 'Use when sending, replying to or posting a message in Telegram, writing to a person, a group, a forum topic or Saved Messages, starting a new topic or a new thread with a bot, or when the user says "send this to …".'
metadata:
  toolset: sends
---

# Sending messages

| Tool                    | Does                                         | Writes |
| ----------------------- | -------------------------------------------- | ------ |
| `telegram_message_send` | sends one text to a chat, optionally a reply | yes    |
| `telegram_topic_create` | creates a topic in a chat with topics        | yes    |

## Finding the chat

- `chat` is a chat id from `telegram_chat_read` (`list`, `view` or `topics`).
  Never use a chat name, a username or a phone number.
- Saved Messages is the user's own chat (`kind: "self"`). It is a safe place to
  try a send.
- `topic` is a topic's id from `telegram_chat_read` `topics`; 1 is General.
  Only a chat `telegram_chat_read` marks `forum: true` has topics: a forum
  supergroup, or a bot with threads. A chat without topics refuses `topic`.
- In a chat with topics, a send without `topic` goes to the General topic. The
  apps show a bot's General topic as "New Chat", so to write in one of a bot's
  threads, list its `topics` and pass the thread's id.
- `reply_to` is the id of a message in that same chat. In a chat with topics,
  the reply stays in the topic of the message it answers.

## A new topic

- List `telegram_chat_read` `topics` first and reuse an existing topic.
- Create one only when the user asks for a new topic or thread (for a bot, the
  apps' "New Chat"), with `telegram_topic_create`.
- Leave `title` out in a bot's chat unless the user gave one; a supergroup's
  topic needs a title.
- Then send with the returned `topic`.
- `uncertain` means the topic may exist: check `topics` before creating it
  again. `duplicate: true` means it was created once: do not create it again.

## The text

- Send what the user asked for, as written. Do not rephrase it, translate it,
  add Markdown (it is not parsed) or sign it.
- Surrounding blank space is trimmed. The text is at most 4096 characters; split
  a longer one into several sends only if the user agrees.

## What it needs

- The sync service must be running: the call goes out through it.
- A result means Telegram accepted the message, not that anyone has read it.

## Failures

Nothing was sent in any of these:

- `forbidden`: the user left the chat, cannot write there, the topic is closed
  or the person blocked them. Tell the user.
- `not_found`: the chat is unknown or out of reach, or the topic or message
  replied to does not exist. Check only accessible chats with
  `telegram_chat_read`; do not try to work around a chat kept out of reach.
- `rate_limited`: wait the seconds the error gives, and never retry sooner.
- `invalid_argument`: fix the argument the error names.

## When it may have gone out

`uncertain` means the message may have been sent. Tell the user, and show the
messages the error lists in `details.sent_like_this` (or say that none was seen
yet). Ask them to check the chat in Telegram. Never send it again unless they
confirm it did not arrive.

`duplicate: true` means it went out once: do not send it again.

## Elsewhere

Sending files is `telegram_file_send` in the `files` toolset (off by default;
see `telegram-files`). Editing, deleting, reacting to, pinning or marking read
are in the `actions` toolset (off by default; see `telegram-actions`).
