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

A flag that is on or off, such as `--read-only`, means `true` alone;
`--read-only=false` turns off what the variable turns on. After the `=` it
takes `true`, `false`, `1` or `0`, as the variable does.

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

  A setting given there wins over its variable, also when it is `false`, an
  empty list or a blank text (except a blank `language`, which counts as left
  out). Leave a setting out to let its variable apply.

  Without a `language` setting, the approval card follows Hermes's own
  `display.language` (or `HERMES_LANGUAGE`), the language of its approval
  buttons, and else stays in English. The plugin passes its own environment
  to the command line it runs, so the variables work too. A running gateway keeps the environment it started with;
  restart it (`hermes gateway restart`) after changing one.

  Under a gateway that serves several profiles (`gateway.multiplex_profiles`),
  the command line gets the secrets of the profile whose turn calls it, over
  the gateway's own environment. Keep the grant key and the tools' credentials
  in each profile's `.env` or secret source: one set only in the gateway's
  environment reaches no profile but the one the gateway was started for.
  Profiles with different grant keys need a `grants_dir` each, since a grant
  signed with another key counts as tampered with and stops every unattended
  write. Any other variable of the gateway, such as
  `TELEGRAM_TOOLS_READ_ONLY`, holds for every profile that does not set it
  itself.

  This describes plugins that run inside the gateway, Hermes's default. With
  `plugins.isolation: host`, Hermes builds the environment of each profile's
  plugins itself: a secret set only in the gateway's environment can then
  reach every profile, and a setting from the `.env` of the profile the
  gateway was started for reaches no other.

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

### The host's approval chats

A host that shows its approval prompts in Telegram takes a tap, or a typed
`yes` or `/approve`, from the account these tools act for, so an agent that
could reach that chat could approve its own calls. Keep every such chat in
`exclude_chats`: the chat with the host's bot (the bot's id, the digits before
`:` in its token, such as `"123456789"`) and every group where the bot asks.

Under Hermes the plugin adds what it can tell on every call: the bot of the
`TELEGRAM_BOT_TOKEN` it can see (reading only the digits before `:`), the bot a
relay names, and the group the current turn speaks in, so that group cannot be
read or written through the tools while Hermes talks there. It cannot see a
token kept only in `config.yaml`, another profile's bot, or a group where a
prompt waits from another turn; add those yourself. The command line the
plugin starts never receives the token.

Elsewhere, such as Claude Code's Telegram channel or OpenClaw, nothing is
added for you: put the bot's chat, and each group where it asks, in that
harness's `exclude_chats`.

## Accounts and the sync service

The tools log in as a device of the user's own account through
[mtcute](https://mtcute.dev), with an `api_id` and `api_hash` you register at
[my.telegram.org](https://my.telegram.org). They never read another client's
data.

- **Each logged-in session has a label**, 1 to 24 lowercase letters, digits and
  `_` (`default` when logging in names none); `grants` is reserved for the
  grants directory. A tool's `account` argument picks the label; leave it out
  when only one session is logged in.
- **Each label keeps its state in one directory**, `<state_dir>/<label>/` (mode
  700): the session and the app credentials, mtcute's storage, the mirror, the
  service's socket, and `incoming/`, the short-lived copies of files in
  transit. `state_dir` defaults to `$XDG_STATE_HOME/telegram-tools`, or
  `~/.local/state/telegram-tools`. Keep it out of shared backups: the session
  reads and sends as you.
- **A sync service holds each label's only connection** and keeps the mirror.
  Chats the mirror keeps are read from the mirror; chats only listed are read
  live via the service. History starts when the service starts following a
  chat; `fetch` adds older history.
- **A new login is shown to your other devices**, and Telegram ends sessions
  unused for the period set under the account's settings.

## Logging in and running the sync service

Before you start, register an app at [my.telegram.org](https://my.telegram.org)
(API development tools) to get an `api_id` and `api_hash`. The tools need
[Node.js](https://nodejs.org/) 24 or later. macOS and Linux are supported.

```sh
# Log in: on your phone, open Telegram > Settings > Devices > Link Desktop Device,
# and scan the QR code this prints.
telegram-tools-cli login --account work

# Start receiving at logon, and restart after a failure.
telegram-tools-cli service install --account work
telegram-tools-cli service status --account work
```

`--account` may be left out when only one label exists (`login` names a new
one `default`), and every command takes `--state-dir` like the tools.

| Command                                                       | What it does                                                                                                    |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `login [--account <label>] [--phone \| --telethon]`           | logs in by QR code (default), phone and code (`--phone`), or Telethon v1 string session (`--telethon`)          |
| `sync [--account <label>] [--keep-disappearing] [--channels]` | runs the sync service in the foreground, logging to standard error, until it is stopped                         |
| `service install \| uninstall \| status [--account <label>]`  | registers the sync service as a launchd agent (macOS) or a systemd user unit (Linux), removes it, or reports it |
| `logout [--account <label>]`                                  | ends the session at Telegram and keeps the mirror, while removing local session storage                         |
| `remove --account <label> [--yes]`                            | uninstalls the service and permanently deletes the label's directory, after `--yes` or typing the label back    |

- **Logging in**: `login` shows a QR code by default. Scan it in Telegram on
  your phone under Settings → Devices → Link Desktop Device. `--phone` logs in
  with your phone number and login code; `--telethon` imports a Telethon v1
  string session, read without echo on a terminal or from standard input. If
  your account uses a two-step verification password, `login` asks for it
  without echo. `TELEGRAM_TOOLS_API_ID` and `TELEGRAM_TOOLS_API_HASH` are used
  when set in the environment; otherwise `login` asks for them (the hash
  without echo) and saves them in `<state_dir>/<label>/app.json` (mode 0600).
- **What the service does**: at first start, the service fetches the chat list
  and seeds the newest 50 messages of chats active in the last 30 days, a few
  at a time and paced to avoid flood limits. After that, every update is stored
  in the mirror as it arrives, the chat list is refreshed every 30 minutes, and
  gaps in message history are filled. Supergroups and channels are mirrored only
  while on the sync list (at most 30); channels also require the `channels`
  setting to be turned on.
- **Where it logs**: on macOS, the service writes its log to the file under
  `~/Library/Logs/io.github.craft-agent.telegram-tools/<label>.log` that
  `service install` prints. On Linux, it logs to the systemd user journal
  (`journalctl --user -u <unit>` as `service status` shows); run
  `loginctl enable-linger` to keep the service running after you log out.
- **On macOS, Login Items lists the service as `telegram-tools-sync-<label>`**:
  the agent starts through that launcher script, which `service install` writes
  to `~/Library/Application Support/io.github.craft-agent.telegram-tools/` and
  `service uninstall` deletes. Switching the item off there stops syncing.
- **Service updates and restarts**: `service install` records this package's
  executable path and Node's, so run `service install` again after updating
  either, or changing `keep_disappearing` or `channels`. Where Node's path
  holds its version, as under a version manager, `service install` records a
  `node` on `PATH` at a path without it that starts the same Node, and warns
  when there is none. That `node` then runs whichever Node the manager makes
  current. `service status` and `telegram_account_read` say when the recorded
  program is gone, once the service has been installed with this version. The
  service restarts after a failure a minute later, but stays down after
  Telegram ends the session.
- **One connection per label**: Telegram can revoke an auth key that connects
  from two places at once. `login`, `logout` and `remove` refuse while the
  service runs; stop it first (`service uninstall`, or stop foreground `sync`).
- **Logging out and removing**: `logout` ends the session at Telegram and keeps
  the mirror, removing only the session storage. `remove` uninstalls the
  service and permanently deletes the label's directory, and on macOS the
  service's log too (`service uninstall` keeps it); on Linux the journal keeps
  the service's entries. If Telegram cannot be reached, the session is removed
  locally; end the session in Telegram under Settings → Devices.
- **Device sessions**: a new login shows on your other devices. Telegram ends
  a session unused for the period set under Settings → Privacy and Security →
  "If away for"; then log in again. `telegram_account_read` tells an agent
  which step a label needs.

## Unofficial, and what Telegram's terms say

The package is not made or endorsed by Telegram. You register your own app
([API terms §2.1](https://core.telegram.org/api/terms)), and the package and the
device name the service logs in as identify it as unofficial (§2.2, §2.3).

- **Telegram's terms forbid using platform data for AI.**
  [§1.5](https://core.telegram.org/api/terms) forbids using data from the
  platform to train or deploy AI, and a broad reading covers an agent reading
  your own chats. Unofficial clients are watched and abuse can freeze or ban
  the account.
- **`keep_disappearing` and `channels` are off by default.** Keeping
  disappearing messages goes against §1.4. With it on, the sync service also
  keeps the files of disappearing, view-once and self-destructing messages as
  they arrive (up to 100 MB each, never programs or archives), so
  `telegram_file_save` can save them after Telegram removed them; turning it
  off deletes those files at the service's next start. For channels, API terms §3.3 asks an
  app showing channel content to show sponsored messages. Sponsored messages are
  never fetched or shown (avoiding untrusted prompts reaching the model), and
  whoever turns `channels` on accepts that §3.3 risk. With `channels` off, no
  channel is listed, read, mirrored or kept on the sync list, and the sync
  service deletes every channel and its mirrored messages from the mirror at its
  next start.

## Skills and toolsets

A skill names its toolset under `metadata` in its frontmatter
(`metadata: { toolset: sends }`, written as a block). OpenCode V2 and Hermes
register it only when the settings register at least one of that toolset's
tools, so a profile with the toolset off, or with all its tools removed, does
not see it; a skill without a toolset is always registered. Claude Code,
Codex, Grok Build and Antigravity install the skill folder whole and pass the
settings only to the MCP server, so they list every skill whatever the
settings select. OpenCode V1 registers no skills, and its copied skills are
all listed too.
