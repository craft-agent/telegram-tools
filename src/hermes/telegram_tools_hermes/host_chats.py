"""The chats where Hermes asks its own questions, kept out of every tool as if ``exclude_chats`` listed them."""

from __future__ import annotations

import json
import os
import re

from .environment import child_environment

#: The variable Hermes keeps its Telegram bot's token in.
BOT_TOKEN_VARIABLE = "TELEGRAM_BOT_TOKEN"

#: The variables a relay names its platforms and their bots in.
RELAY_PLATFORMS_VARIABLE = "GATEWAY_RELAY_PLATFORMS"
RELAY_BOT_IDS_VARIABLE = "GATEWAY_RELAY_BOT_IDS"

#: The variable the command line reads ``exclude_chats`` from when no flag sets it.
EXCLUDE_CHATS_VARIABLE = "TELEGRAM_TOOLS_EXCLUDE_CHATS"

#: The flag of the ``exclude_chats`` setting.
EXCLUDE_CHATS_FLAG = "--exclude-chats"

#: What Hermes calls Telegram, in a relay's platforms and in a session.
TELEGRAM = "telegram"

#: The session values that tell where the current turn speaks.
SESSION_PLATFORM_KEY = "HERMES_SESSION_PLATFORM"
SESSION_CHAT_ID_KEY = "HERMES_SESSION_CHAT_ID"

#: A bot token starts with the bot's user id, which is the id of its chat with a person.
_TOKEN_PATTERN = re.compile(r"([0-9]+):")

#: The id of a group or supergroup, as the Bot API and the tools both write it.
_GROUP_PATTERN = re.compile(r"-[0-9]+")

#: What separates the names in a relay's platform list.
_NAME_SEPARATORS = re.compile(r"[,\s]+")


def host_bot_chat() -> str | None:
    """The chat id of the bot whose token Hermes holds, or ``None`` when it cannot be told.

    The token is read through Hermes' secret scope, which honours the profile. Where that module is absent
    (the plugin run outside Hermes) the process environment is read instead; where it raises, the bot is
    unknown and the environment is not read, since it could hold another profile's token. Only the digits
    before the ``:`` leave this function; the token and what follows its ``:`` are never kept or returned.
    """
    try:
        from agent.secret_scope import get_secret as read
    except ImportError:
        read = os.environ.get
    except Exception:
        return None
    try:
        match = _TOKEN_PATTERN.match(read(BOT_TOKEN_VARIABLE) or "")
    except Exception:
        return None
    bot = match.group(1) if match else None
    del match
    return bot


def relay_bot_chat() -> str | None:
    """The chat id of the Telegram bot a relay names, or ``None`` without a relay for Telegram or with a malformed one."""
    try:
        platforms = _NAME_SEPARATORS.split(os.environ.get(RELAY_PLATFORMS_VARIABLE, "").lower())
        if TELEGRAM not in platforms:
            return None
        bot_id = json.loads(os.environ.get(RELAY_BOT_IDS_VARIABLE, ""))[TELEGRAM]["botId"]
        if isinstance(bot_id, bool) or not isinstance(bot_id, (int, str)):
            return None
        text = str(bot_id)
        if not (text.isascii() and text.isdecimal()) or int(text) <= 0:
            return None
        return str(int(text))
    except Exception:
        return None


def session_group_chat() -> str | None:
    """The id of the group or supergroup the current turn speaks in, or ``None`` outside one.

    A private chat has a positive id and is the person's own, so it is never taken.
    """
    try:
        from gateway.session_context import get_session_env
    except ImportError:
        return None
    try:
        platform = get_session_env(SESSION_PLATFORM_KEY)
        chat = get_session_env(SESSION_CHAT_ID_KEY)
        if not isinstance(platform, str) or platform.strip().lower() != TELEGRAM or not isinstance(chat, str):
            return None
        chat = chat.strip()
        return chat if _GROUP_PATTERN.fullmatch(chat) else None
    except Exception:
        return None


def host_chat_ids() -> list[str]:
    """The chats to keep out of every tool, unique, in this order: the bot, the relay's bot, the turn's group.

    Read on every call, since the turn and the scope change with it.
    """
    found = (host_bot_chat(), relay_bot_chat(), session_group_chat())
    return list(dict.fromkeys(chat for chat in found if chat))


def _entries(value: str) -> list[str]:
    """The entries of a comma-separated list, trimmed and without blanks."""
    return [entry for item in value.split(",") if (entry := item.strip())]


def with_host_chats(flags: list[str]) -> list[str]:
    """``flags`` with the host's chats added to ``--exclude-chats``; ``flags`` as they are when there are none.

    The entries come from the flag when ``flags`` has one, in either form and also when it lists none, else from
    the variable the flag would override, as the command line would get it for the calling profile, so neither is
    lost. Entries are not checked here: the command line does, and a malformed setting still fails.
    """
    host = host_chat_ids()
    if not host:
        return flags
    kept: list[str] = []
    listed: str | None = None
    index = 0
    while index < len(flags):
        flag, equals, value = flags[index].partition("=")
        if flag == EXCLUDE_CHATS_FLAG and equals:
            listed = value
            index += 1
        elif flag == EXCLUDE_CHATS_FLAG and index + 1 < len(flags):
            listed = flags[index + 1]
            index += 2
        else:
            kept.append(flags[index])
            index += 1
    if listed is None:
        listed = child_environment().get(EXCLUDE_CHATS_VARIABLE, "")
    chats = list(dict.fromkeys([*_entries(listed), *host]))
    return [*kept, EXCLUDE_CHATS_FLAG, ",".join(chats)]
