# Onboarding

One command sets up Earpiece on macOS or Linux, asks before installing anything, and leaves Claude Desktop ready to use.

```bash
npx earpiece                       # the npm release
npx github:TimMikeladze/earpiece   # the latest main
```

## Which assistants work

Earpiece speaks MCP over stdio, so the assistant's app has to run local MCP servers. Setup registers Earpiece with Claude Desktop. It writes the registration to `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS and `~/.config/Claude/claude_desktop_config.json` on Linux.

For [voice mode on your phone](https://support.claude.com/en/articles/11101966-use-voice-mode), use a conversation that supports [local connectors through Claude Desktop](https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile). If Claude can’t list Earpiece’s adapters, check that the conversation is connected to the right computer and [Earpiece is running in Claude Desktop](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop).

Other MCP hosts that start a local command can run Earpiece too. For remote access, use a host that can pair devices and make local tools available to your phone. Earpiece needs no port forwarding or public server. Point the host at the installed server using an absolute path.

```json
{ "command": "node", "args": ["/home/<you>/.earpiece/app/dist/server.js"] }
```

ChatGPT only connects to remote MCP servers over SSE or streamable HTTP ([OpenAI developer mode](https://developers.openai.com/api/docs/guides/developer-mode)). Earpiece doesn't serve HTTP yet, so ChatGPT can't reach it.

## Distribution

- The package has an `earpiece` bin with `setup` (default), `check`, `serve`, `app` and `uninstall`. `prepare` builds with `tsc` and `node`, so a git install works without Bun.
- Published to npm as `earpiece` under the MIT license. `bun run release` bumps the version, commits, tags and pushes; `npm publish` then runs the typecheck and tests (`prepublishOnly`), builds (`prepare`) and uploads. See [Release](desktop-distribution.md#release).
- One skill, `skills/earpiece`, covers setup, config edits and troubleshooting. It ships inside the package, the wizard links it for Claude Code, and `npx skills add TimMikeladze/earpiece` installs it for any agent the skills CLI supports. An agent shell has no TTY, so the skill runs setup with `--no-install` and asks the user before each install command.
- A Claude Desktop extension bundle (`.mcpb`) is a possible later one-click option. Not built.

## Install location

- Run from a git checkout: register the checkout's `dist/server.js` in place.
- Anything else (npx cache, tarball): copy `package.json`, `dist` (without `dist/test`), `config.schema.json`, `config.example.yaml`, `README.md`, `skills/`, and the runtime dependencies resolved from the package into `~/.earpiece/app` (`$EARPIECE_HOME/app` if set), swapping the directory in one rename. Desktop never points into the npx cache. `EARPIECE_INSTALL_MODE=copy` forces a copy for tests.

## Wizard steps

1. Preflight, no writes: macOS or Linux (Windows exits with a pointer to manual registration); parse the Desktop registration and `config.yaml`. The registration lives in `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS and `$XDG_CONFIG_HOME/Claude/claude_desktop_config.json` (default `~/.config/Claude`) on Linux.
2. Tools: Claude Desktop (`brew install --cask claude`, macOS only), tmux (`brew install tmux`), Claude Code (`brew install --cask claude-code`), Codex (`brew install --cask codex`), Orca (no installer; Homebrew's `orca` cask is an unrelated plotly tool). One yes per install, showing the command. Without Homebrew, print its install line instead of running it. On Linux setup only reports what's missing, since the casks are macOS-only; install with your package manager.
3. Copy the app if needed.
4. Config: migrate env settings, write or update the schema line, ask for a default agent if unset, offer a starter `standup` command if there are no commands.
5. Register with Desktop after a timestamped backup.
6. Link `~/.claude/skills/earpiece` when `~/.claude` exists. Ask before replacing anything already there. Remove `agentic-voice-relay`, `agent-bridge` and `agent-bridge-config` links from earlier versions.
7. Check: start the registered server and count tools; list Orca projects when Orca is configured.
8. Menu bar app, Apple Silicon Macs only: ask, then download `Earpiece.app` from the GitHub release named in the package's `macos/app.json`, check its SHA-256 and copy it to `~/Applications` (or over a copy in `/Applications`) and open it. `--yes` installs without opening; a run with no TTY and no `--yes` skips it. Same as `earpiece app`.
9. Offer to restart Claude Desktop if it's running, on macOS only. Never without an interactive yes.

## Freefall

Setup checks for a configured `binaries.freefall` or a `freefall` executable on PATH. With no preference saved, an interactive install offers to enable it, defaulting to no. `--yes` skips this question. Use `--freefall` to opt in explicitly. Setup lists the CLI's MCP tools before enabling the adapter. It never installs Freefall or registers a second server. See [Freefall](freefall.md).

## Migrating from agentic-voice-relay or agent-bridge

Earpiece was called agentic-voice-relay, and agent-bridge before that. Setup migrates either install:

- Replaces the `agentic-voice-relay` or `agent-bridge` entry in `claude_desktop_config.json` with `earpiece`. Other env in the entry is kept.
- A registration whose `AGENTIC_VOICE_RELAY_CONFIG` or `AGENT_BRIDGE_CONFIG` points at the old default config moves to `~/.earpiece/config.yaml`. A custom path is kept as `EARPIECE_CONFIG`.
- Copies `~/.agentic-voice-relay/config.yaml` and `tasks.yaml` into `~/.earpiece` when the new files don't exist. Without those, it copies `~/.config/agent-bridge/config.yaml` and `~/.local/state/agent-bridge/tasks.yaml`.
- Removes the old skill links.

The old files stay in place, including the app copied to `~/.agentic-voice-relay/app`. Delete `~/.agentic-voice-relay` once `earpiece` works in Claude Desktop. `AGENTIC_VOICE_RELAY_*` environment overrides are no longer read; rename them to `EARPIECE_*`.

## Modes

- Interactive (TTY): prompts as above.
- `--yes`: accept every default and install, still no Desktop restart.
- `--no-install`: never run installers.
- No TTY and no `--yes`: no prompts, installs, restarts, or new config keys. Same result as the old `install:desktop`.
- Re-running is safe: user edits in `config.yaml` are kept, and unchanged steps report "ok".

## Uninstall

`earpiece uninstall` lists what it found and asks once before removing it.

- The `earpiece` entry in `claude_desktop_config.json`, and one under an earlier name, after a timestamped backup. Other servers stay. A file it can't parse stops the command before anything is removed.
- The `earpiece` server in Codex's `config.toml`, through `codex mcp remove`. Without the `codex` command it says where to remove it.
- The skill link in `~/.claude/skills`, only if it's a link to a `skills/earpiece` folder.
- `Earpiece.app` in `/Applications` or `~/Applications`, checked by bundle ID, and the login item if the app added one.
- `~/.earpiece/app`. A git checkout is never touched.

A second question, defaulting to no, covers the config, task records and logs. `--yes` skips the questions and keeps them; `--purge` deletes them. Only files Earpiece writes are deleted, so anything else in the folder stays. A config registered from another folder with `EARPIECE_CONFIG` is kept. With no terminal and no `--yes` the command only prints the list. Agents it started keep running in tmux or Orca.
