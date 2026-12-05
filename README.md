# telegram-tools

Unofficial Telegram tools for coding agents: chats, messages, received files, sends and actions.

It runs in OpenCode, Claude Code, Codex, Grok Build, Antigravity, Hermes Agent
and any other MCP host. The tools need [Node.js](https://nodejs.org/) 24 or
later.

## Install

Install from a release, never from the default branch: only a release tag
carries the built `dist/`. In the commands below, `<version>` is a release's
version (`1.2.3`).

OpenCode takes the package in `opencode.json`:

```json
{
  "plugins": [{ "package": "@craftsamo/telegram-tools@<version>" }],
  "permissions": [{ "action": "telegram_*", "resource": "*", "effect": "ask" }]
}
```

The other harnesses install it as a plugin:

```sh
# Claude Code
claude plugin marketplace add craft-agent/plugins
claude plugin install telegram-tools@craft-agent

# Codex
codex plugin marketplace add craft-agent/plugins
codex plugin add telegram-tools@craft-agent

# Grok Build
grok plugin install craft-agent/telegram-tools@v<version> --trust

# Antigravity
agy plugin install https://github.com/craft-agent/telegram-tools/tree/v<version>

# Hermes Agent installs a commit: <sha> is the one the release tag names
gh api repos/craft-agent/telegram-tools/commits/v<version> --jq .sha
hermes plugins install craft-agent/telegram-tools --ref <sha>
hermes plugins enable telegram-tools
```

[`docs/install.md`](docs/install.md) covers OpenCode V1, pinning Claude Code and
Codex to a release, any other MCP host, and what each harness needs to know
after installing.

## Tools and skills

Each toolset comes with a skill that tells an agent how to use its tools.

| Toolset   | Covers                                                                            |
| --------- | --------------------------------------------------------------------------------- |
| `account` | reading local login, sync service and mirror state                                |
| `chats`   | finding chats and reading their messages                                          |
| `sync`    | the sync list of supergroups and channels to mirror                               |
| `sends`   | sending texts to chats and creating forum topics                                  |
| `files`   | saving received files and sending files; off by default                           |
| `actions` | editing, deleting, reacting to, pinning and marking messages read; off by default |
| `grants`  | delegating bounded writes for jobs where no person can answer; off by default     |

[`docs/tools.md`](docs/tools.md) lists every tool with what it does and its
write class.

## Documentation

| Document                           | What it covers                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| [Install](docs/install.md)         | every harness's install steps and what to know after installing               |
| [Tools](docs/tools.md)             | every tool, by toolset, with what it does and its write class                 |
| [Settings](docs/settings.md)       | the settings, their flags and variables, and where each harness reads them    |
| [Permissions](docs/permissions.md) | which calls each harness asks about, and grants for writes no one can approve |
| [Development](docs/development.md) | adding a tool, declaring its options, and the repository's layout             |
| [Conventions](docs/conventions.md) | how the tools are named and how they behave                                   |
| [Releasing](RELEASING.md)          | how a release is made                                                         |
| [Contributing](CONTRIBUTING.md)    | how to propose a change and get it merged                                     |

## License

[AGPL-3.0 with Commons Clause](LICENSE)
