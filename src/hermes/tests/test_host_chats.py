"""Tests of finding the chats where Hermes asks its own questions and of keeping them out of the tools."""

from __future__ import annotations

import json
import os
import sys
import types
import unittest
from collections.abc import Callable
from typing import Any
from unittest import mock

from support import HOST_VARIABLES, StubContext, host_chats, settings
from test_environment import hermes

BOT_ID = "123456789"
SECRET = "AAFake-secret_part"
TOKEN = f"{BOT_ID}:{SECRET}"
RELAY_BOT_ID = "555000111"
GROUP = "-1001234567890"
FLAG = host_chats.EXCLUDE_CHATS_FLAG


def environment(**values: str) -> Any:
    """The process environment holding ``values`` and none of the variables the plugin reads."""
    env = mock.patch.dict("os.environ", values)
    env.start()
    for name in HOST_VARIABLES:
        if name not in values:
            os.environ.pop(name, None)
    return env


def secret_scope(get_secret: Callable[[str], Any]) -> Any:
    """Hermes' ``agent.secret_scope`` with ``get_secret`` in ``sys.modules``."""
    modules = {"agent": types.ModuleType("agent"), "agent.secret_scope": types.SimpleNamespace(get_secret=get_secret)}
    return mock.patch.dict(sys.modules, modules)


def without_secret_scope() -> Any:
    return mock.patch.dict(sys.modules, {"agent": None, "agent.secret_scope": None})


def session(values: dict[str, str | None]) -> Any:
    """Hermes' ``gateway.session_context`` answering ``get_session_env`` from ``values``."""
    modules = {
        "gateway": types.ModuleType("gateway"),
        "gateway.session_context": types.SimpleNamespace(get_session_env=lambda name, default="": values.get(name, default)),
    }
    return mock.patch.dict(sys.modules, modules)


def without_session() -> Any:
    return mock.patch.dict(sys.modules, {"gateway": None, "gateway.session_context": None})


class HostCase(unittest.TestCase):
    def environ(self, **values: str) -> None:
        env = environment(**values)
        self.addCleanup(env.stop)

    def using(self, patcher: Any) -> None:
        patcher.start()
        self.addCleanup(patcher.stop)


class HostBotTest(HostCase):
    def test_the_digits_before_the_colon_of_the_scoped_token_are_the_bot(self) -> None:
        self.using(secret_scope(lambda name: TOKEN if name == "TELEGRAM_BOT_TOKEN" else None))
        self.assertEqual(host_chats.host_bot_chat(), BOT_ID)

    def test_a_token_that_does_not_start_with_digits_and_a_colon_gives_none(self) -> None:
        for value in ("abc:def", "123456789", ":secret", " 12:x", "", None, 12345, ["1:2"]):
            with self.subTest(value=value):
                self.using(secret_scope(lambda name, value=value: value))
                self.assertIsNone(host_chats.host_bot_chat())

    def test_a_scope_that_raises_leaves_the_bot_unknown_and_the_environment_unread(self) -> None:
        self.environ(TELEGRAM_BOT_TOKEN="999:other-profile-secret")

        def refuse(name: str) -> str:
            raise RuntimeError(f"no scope for {name}")

        self.using(secret_scope(refuse))
        self.assertIsNone(host_chats.host_bot_chat())

    def test_without_hermes_the_environment_is_read(self) -> None:
        self.environ(TELEGRAM_BOT_TOKEN=TOKEN)
        self.using(without_secret_scope())
        self.assertEqual(host_chats.host_bot_chat(), BOT_ID)

    def test_without_hermes_and_without_a_token_there_is_no_bot(self) -> None:
        self.environ()
        self.using(without_secret_scope())
        self.assertIsNone(host_chats.host_bot_chat())

    def test_the_scope_is_read_before_the_environment(self) -> None:
        self.environ(TELEGRAM_BOT_TOKEN="999:other-profile-secret")
        self.using(secret_scope(lambda name: TOKEN))
        self.assertEqual(host_chats.host_bot_chat(), BOT_ID)

    def test_no_secret_text_reaches_a_result(self) -> None:
        self.environ(
            TELEGRAM_BOT_TOKEN=TOKEN,
            GATEWAY_RELAY_PLATFORMS="telegram",
            GATEWAY_RELAY_BOT_IDS=json.dumps({"telegram": {"botId": RELAY_BOT_ID}}),
        )
        self.using(without_secret_scope())
        self.using(session({"HERMES_SESSION_PLATFORM": "telegram", "HERMES_SESSION_CHAT_ID": GROUP}))
        results = [
            host_chats.host_bot_chat(),
            host_chats.relay_bot_chat(),
            host_chats.session_group_chat(),
            *host_chats.host_chat_ids(),
            *host_chats.with_host_chats([FLAG, "7"]),
        ]
        for result in results:
            self.assertNotIn(SECRET, result)
            self.assertNotIn(TOKEN, result)

    def test_a_scope_that_raises_with_the_token_in_its_message_leaks_nothing(self) -> None:
        def refuse(name: str) -> str:
            raise RuntimeError(TOKEN)

        self.using(secret_scope(refuse))
        self.assertIsNone(host_chats.host_bot_chat())


class RelayBotTest(HostCase):
    def relay(self, platforms: str | None, bot_ids: str | None) -> str | None:
        values = {}
        if platforms is not None:
            values["GATEWAY_RELAY_PLATFORMS"] = platforms
        if bot_ids is not None:
            values["GATEWAY_RELAY_BOT_IDS"] = bot_ids
        self.environ(**values)
        return host_chats.relay_bot_chat()

    def test_a_relay_for_telegram_names_its_bot(self) -> None:
        document = json.dumps({"telegram": {"botId": int(RELAY_BOT_ID)}, "discord": {"botId": "9"}})
        for platforms in ("telegram", "Telegram", "discord, TELEGRAM", "discord telegram", " telegram,,"):
            with self.subTest(platforms=platforms):
                self.assertEqual(self.relay(platforms, document), RELAY_BOT_ID)

    def test_a_bot_id_may_be_text_of_digits(self) -> None:
        self.assertEqual(self.relay("telegram", json.dumps({"telegram": {"botId": RELAY_BOT_ID}})), RELAY_BOT_ID)

    def test_a_malformed_relay_gives_none(self) -> None:
        for bot_ids in (
            "not json",
            "",
            "[]",
            "{}",
            json.dumps({"telegram": "x"}),
            json.dumps({"telegram": {}}),
            json.dumps({"telegram": {"botId": 0}}),
            json.dumps({"telegram": {"botId": -5}}),
            json.dumps({"telegram": {"botId": "-5"}}),
            json.dumps({"telegram": {"botId": "12a"}}),
            json.dumps({"telegram": {"botId": "１２３"}}),
            json.dumps({"telegram": {"botId": 1.5}}),
            json.dumps({"telegram": {"botId": True}}),
            json.dumps({"telegram": {"botId": None}}),
            json.dumps({"telegram": {"botId": ["1"]}}),
        ):
            with self.subTest(bot_ids=bot_ids):
                self.assertIsNone(self.relay("telegram", bot_ids))

    def test_a_relay_not_for_telegram_gives_none(self) -> None:
        document = json.dumps({"telegram": {"botId": RELAY_BOT_ID}})
        for platforms in (None, "", "discord", "telegram-extra"):
            with self.subTest(platforms=platforms):
                self.assertIsNone(self.relay(platforms, document))

    def test_a_relay_without_bot_ids_gives_none(self) -> None:
        self.assertIsNone(self.relay("telegram", None))


class SessionGroupTest(HostCase):
    def group(self, platform: str | None, chat: str | None) -> str | None:
        self.using(session({"HERMES_SESSION_PLATFORM": platform, "HERMES_SESSION_CHAT_ID": chat}))
        return host_chats.session_group_chat()

    def test_a_telegram_group_is_added(self) -> None:
        self.assertEqual(self.group("telegram", GROUP), GROUP)
        self.assertEqual(self.group("Telegram", "-4242"), "-4242")

    def test_a_private_chat_is_never_added(self) -> None:
        self.assertIsNone(self.group("telegram", "987654321"))

    def test_another_platform_is_never_added(self) -> None:
        self.assertIsNone(self.group("discord", GROUP))
        self.assertIsNone(self.group(None, GROUP))

    def test_what_is_not_a_group_id_gives_none(self) -> None:
        for chat in (None, "", "-", "-12a", "12-3", "- 1", "group", "-1\n2"):
            with self.subTest(chat=chat):
                self.assertIsNone(self.group("telegram", chat))

    def test_without_hermes_there_is_no_group(self) -> None:
        self.using(without_session())
        self.assertIsNone(host_chats.session_group_chat())

    def test_a_session_that_raises_gives_none(self) -> None:
        def broken(name: str, default: str = "") -> str:
            raise RuntimeError("no session")

        modules = {"gateway": types.ModuleType("gateway"), "gateway.session_context": types.SimpleNamespace(get_session_env=broken)}
        self.using(mock.patch.dict(sys.modules, modules))
        self.assertIsNone(host_chats.session_group_chat())


class HostChatIdsTest(HostCase):
    def test_none_known_gives_none(self) -> None:
        self.environ()
        self.using(without_secret_scope())
        self.using(without_session())
        self.assertEqual(host_chats.host_chat_ids(), [])

    def test_the_order_is_bot_relay_group(self) -> None:
        with mock.patch.multiple(
            host_chats,
            host_bot_chat=lambda: BOT_ID,
            relay_bot_chat=lambda: RELAY_BOT_ID,
            session_group_chat=lambda: GROUP,
        ):
            self.assertEqual(host_chats.host_chat_ids(), [BOT_ID, RELAY_BOT_ID, GROUP])

    def test_a_chat_two_sources_find_is_listed_once(self) -> None:
        with mock.patch.multiple(
            host_chats,
            host_bot_chat=lambda: BOT_ID,
            relay_bot_chat=lambda: BOT_ID,
            session_group_chat=lambda: None,
        ):
            self.assertEqual(host_chats.host_chat_ids(), [BOT_ID])

    def test_a_source_that_finds_nothing_is_skipped(self) -> None:
        with mock.patch.multiple(
            host_chats, host_bot_chat=lambda: None, relay_bot_chat=lambda: RELAY_BOT_ID, session_group_chat=lambda: None
        ):
            self.assertEqual(host_chats.host_chat_ids(), [RELAY_BOT_ID])


class WithHostChatsTest(HostCase):
    def host(self, *chats: str) -> None:
        patcher = mock.patch.object(host_chats, "host_chat_ids", return_value=list(chats))
        self.using(patcher)

    def test_the_flag_is_the_one_the_setting_gives(self) -> None:
        self.assertEqual(settings.option_flags(StubContext({"exclude_chats": ["5"]})), [FLAG, "5"])

    def test_nothing_to_add_leaves_the_flags_as_they_are(self) -> None:
        self.environ(TELEGRAM_TOOLS_EXCLUDE_CHATS="7")
        self.host()
        flags = ["--read-only", FLAG, "5,6"]
        self.assertIs(host_chats.with_host_chats(flags), flags)
        self.assertEqual(flags, ["--read-only", FLAG, "5,6"])

    def test_without_the_flag_the_variable_is_kept_and_the_host_chats_follow(self) -> None:
        self.environ(TELEGRAM_TOOLS_EXCLUDE_CHATS=" 7, ,8 ,")
        self.host(BOT_ID, GROUP)
        self.assertEqual(
            host_chats.with_host_chats(["--read-only"]), ["--read-only", FLAG, f"7,8,{BOT_ID},{GROUP}"]
        )

    def test_the_variable_is_the_calling_profiles_where_one_gateway_serves_several(self) -> None:
        self.environ(TELEGRAM_TOOLS_EXCLUDE_CHATS="7")
        self.host(BOT_ID)
        for scope, listed in (({"TELEGRAM_TOOLS_EXCLUDE_CHATS": "8"}, f"8,{BOT_ID}"), ({}, f"7,{BOT_ID}")):
            with self.subTest(scope=scope), hermes(scope, several=True):
                self.assertEqual(host_chats.with_host_chats([]), [FLAG, listed])

    def test_without_the_flag_and_the_variable_only_the_host_chats_are_listed(self) -> None:
        self.environ()
        self.host(BOT_ID)
        self.assertEqual(host_chats.with_host_chats([]), [FLAG, BOT_ID])

    def test_the_flag_wins_over_the_variable_and_is_kept_once(self) -> None:
        self.environ(TELEGRAM_TOOLS_EXCLUDE_CHATS="7")
        self.host(BOT_ID)
        self.assertEqual(
            host_chats.with_host_chats(["--toolsets", "chats", FLAG, "5, 6,,", "--read-only"]),
            ["--toolsets", "chats", "--read-only", FLAG, f"5,6,{BOT_ID}"],
        )

    def test_the_flag_in_its_equals_form_wins_over_the_variable_even_when_empty(self) -> None:
        self.environ(TELEGRAM_TOOLS_EXCLUDE_CHATS="7")
        self.host(BOT_ID)
        for given, listed in ((f"{FLAG}=5,6", f"5,6,{BOT_ID}"), (f"{FLAG}=", BOT_ID)):
            with self.subTest(given=given):
                self.assertEqual(
                    host_chats.with_host_chats(["--toolsets=", given, "--read-only"]),
                    ["--toolsets=", "--read-only", FLAG, listed],
                )

    def test_a_chat_already_listed_is_not_repeated(self) -> None:
        self.environ()
        self.host(BOT_ID, GROUP)
        self.assertEqual(host_chats.with_host_chats([FLAG, f"{GROUP},3"]), [FLAG, f"{GROUP},3,{BOT_ID}"])

    def test_entries_are_not_checked(self) -> None:
        self.environ()
        self.host(BOT_ID)
        self.assertEqual(host_chats.with_host_chats([FLAG, "private"]), [FLAG, f"private,{BOT_ID}"])

    def test_the_given_flags_are_not_changed(self) -> None:
        self.environ()
        self.host(BOT_ID)
        flags = [FLAG, "5"]
        host_chats.with_host_chats(flags)
        self.assertEqual(flags, [FLAG, "5"])


if __name__ == "__main__":
    unittest.main()
