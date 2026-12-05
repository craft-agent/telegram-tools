# Settings

Every entry point takes the same settings. A flag wins over its environment
variable, and an option or setting wins over the variable too.

| Setting             | Flag                    | Variable                           | Meaning                                                                                                                                                               |
| ------------------- | ----------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toolsets`          | `--toolsets`            | `TELEGRAM_TOOLS_TOOLSETS`          | the toolsets that are on, or `all`; default those `src/project.ts` names                                                                                              |
| `read_only`         | `--read-only`           | `TELEGRAM_TOOLS_READ_ONLY`         | registers no tool that writes; wins over every other setting                                                                                                          |
| `unattended`        | `--unattended`          | `TELEGRAM_TOOLS_UNATTENDED`        | no person can answer: a write runs only under a grant that covers it; off by default                                                                                  |
| `grants_dir`        | `--grants-dir`          | `TELEGRAM_TOOLS_GRANTS_DIR`        | where grants and their use are kept; default `$XDG_STATE_HOME/telegram-tools/grants`, else `~/.local/state/telegram-tools/grants`                                     |
| `tools`             | `--tools`               | `TELEGRAM_TOOLS_TOOLS`             | single tools to add by ID, whatever their toolset                                                                                                                     |
| `exclude_tools`     | `--exclude-tools`       | `TELEGRAM_TOOLS_EXCLUDE_TOOLS`     | single tools to remove by ID; wins over `tools` and `toolsets`                                                                                                        |
| `confirm`           | `--confirm`             | `TELEGRAM_TOOLS_CONFIRM`           | MCP server only: `harness` (default) or `elicitation`, as the conventions say                                                                                         |
| `language`          | `--language`            | `TELEGRAM_TOOLS_LANGUAGE`          | native plugins only: the approval prompt's language, such as `ja`                                                                                                     |
| `emoji`             | —                       | —                                  | Hermes only: the emoji shown beside each toolset, by toolset name (`""` for none)                                                                                     |
| `require_plugins`   | —                       | —                                  | Hermes only: the plugins that must be loaded; while one is not, every write is refused before it is approved                                                          |
| `state_dir`         | `--state-dir`           | `TELEGRAM_TOOLS_STATE_DIR`         | `path`: where every label's state lives; default `$XDG_STATE_HOME/telegram-tools`                                                                                     |
| `download_dir`      | `--download-dir`        | `TELEGRAM_TOOLS_DOWNLOAD_DIR`      | `path`: where `telegram_file_save` saves received files, a folder per message; default `~/Downloads/telegram-tools`; read by the tools, no service restart needed     |
| `download_max_mb`   | `--download-max-mb <n>` | `TELEGRAM_TOOLS_DOWNLOAD_MAX_MB`   | `number`: the largest file a download takes, in MB; whole number 1..2000, default 100; read by the tools, no service restart needed                                   |
| `send_dirs`         | `--send-dirs`           | `TELEGRAM_TOOLS_SEND_DIRS`         | `paths`: the directories files may be sent from, besides the working directory; default none; read by the tools, no service restart needed                            |
| `exclude_chats`     | `--exclude-chats`       | `TELEGRAM_TOOLS_EXCLUDE_CHATS`     | `list`: chat ids every tool leaves out; default none; read by the tools, no service restart needed                                                                    |
| `keep_disappearing` | `--keep-disappearing`   | `TELEGRAM_TOOLS_KEEP_DISAPPEARING` | `boolean`: keep disappearing and view-once messages for the user; off by default; read by `sync` and `service install`, run `service install` again after changing it |
| `channels`          | `--channels`            | `TELEGRAM_TOOLS_CHANNELS`          | `boolean`: list, read, mirror and send to channels; off by default, see below; read by `sync` and `service install`, run `service install` again after changing it    |

`TELEGRAM_TOOLS_GRANT_KEY` is a variable only, never a flag or a plugin
option. Use at least 32 characters, for example from `openssl rand -hex 32`,
stored where the host keeps secrets. Without it no write runs while
unattended and no grant can be created. Codex forwards it alongside the
settings' variables, as described below.

Lists are comma-separated in a flag or a variable. These are this package's own
settings listed in `options` in `src/project.ts`: `state_dir`, `download_dir`,
`download_max_mb`, `send_dirs`, `exclude_chats`, `keep_disappearing` and
`channels`. They are read the same way. A `path` is trimmed; `~` and `~/…` (also with the platform
separator) stand for the home directory (`HOME` when it is absolute, else the
account's). It must then be absolute and reaches the tool normalized, without
a filesystem check. `paths` is a list of such paths, comma-separated in a flag or variable
and an array of strings in a plugin option. A blank path counts as unset, so
the default applies. Blank list items are dropped; a list with none left also
counts as unset.
Bounds check only a given value, not an unset option. Refused values are
`invalid_argument`, naming the flag, variable or option and what it must be.
Hermes passes paths and lists to the command line, which checks the paths and
bounds. Where each harness reads them:

- **OpenCode** takes the plugin `options` shown under
  [OpenCode](install.md#opencode), with lists as arrays, `read_only` as a
  boolean, `state_dir` and `download_dir` as paths, and `download_max_mb` as a
  number, `send_dirs` as an array of paths, and falls back to the variables. V2
  runs plugins in its background service, which keeps the environment it
  started with: a variable set where `opencode run` starts has no effect until
  the service is restarted in that environment (`opencode service restart`). V1
  runs plugins in its own process.
- **Hermes** takes `plugins.entries.telegram-tools.settings` in
  `config.yaml`:

  ```yaml
  plugins:
    entries:
      telegram-tools:
        settings:
          read_only: false
          exclude_tools: []
  ```

  Without a `language` setting, the approval card follows Hermes's own
  `display.language` (or `HERMES_LANGUAGE`), the language of its approval
  buttons, and else stays in English. The plugin passes its own environment
  to the command line it runs, so the variables work too. A running gateway keeps the environment it started with;
  restart it (`hermes gateway restart`) after changing one.

- **Claude Code, Grok Build and Antigravity** start the plugin's server without
  flags and pass it the client's environment, so set the variables in the
  environment the harness runs in.
- **Codex** passes a plugin's MCP server only a few basic variables (such as
  `PATH` and `HOME`) and those the plugin's manifest names, which are the
  variables above: set them in the environment Codex runs in. A variable the
  tools read besides the settings belongs in `toolVariables` in
  `src/project.ts`; `pnpm run manifests` adds it to the manifest after the
  settings' variables. To pass flags, or to give the server a variable the
  package does not name, add the server under `[mcp_servers]` in Codex's
  `config.toml` instead of using the plugin: flags go in `args`, `env_vars`
  names the variables to forward from Codex's environment, and `env` sets
  fixed values.

  ```toml
  [mcp_servers.telegram-tools]
  command = "npx"
  args = ["-y", "@craftsamo/telegram-tools@<version>", "--read-only"]
  env_vars = ["TELEGRAM_TOOLS_TOOLSETS"]
  ```

`exclude_chats` keeps the named chats out of every tool: lists, searches and
account counts leave them out, and a call naming one fails as `not_found`,
just like an unknown chat. The sync list leaves them out too, but its `size`
still counts them toward the 30-chat limit. The service keeps mirroring them.
Messages in other chats keep their ids and stored quotes or forward names,
but never look up an excluded chat's name or replied text. A malformed id
fails chat tools with `invalid_argument`.

Set it per harness, in that harness's plugin option or setting, not the shared
`TELEGRAM_TOOLS_EXCLUDE_CHATS` variable when only one harness should leave a
chat out. For OpenCode V2, in `opencode.json`:

```json
{
  "plugins": [
    {
      "package": "@craftsamo/telegram-tools@<version>",
      "options": { "exclude_chats": ["-1001234567890"] }
    }
  ]
}
```

For Hermes, in `config.yaml` (quote each id):

```yaml
plugins:
  entries:
    telegram-tools:
      settings:
        exclude_chats:
          - "-1001234567890"
```

OpenCode and Hermes refuse a call naming an excluded chat before asking for
approval. MCP clients (Claude Code, Codex, Grok Build and Antigravity) draw
their own prompt before the server sees the call, so they may still ask about
it by its id; the server then refuses it.
