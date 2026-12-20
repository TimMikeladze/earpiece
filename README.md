<h1 align="center"><img src="desktop/icon.iconset/icon_128x128.png" width="64" alt=""><br>Earpiece</h1>

Use voice input in Claude Desktop, the Codex app or any desktop agent that can call local MCP tools. Ask it to start a coding task, check on a build or run one of your scripts.

Earpiece runs on your computer as a local MCP server. If your agent supports remote access to local tools, you can also use voice mode on your phone. Keep the computer awake and online with the desktop app open.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/voice-dark.svg">
  <img src="./assets/voice-light.svg" width="100%" alt="Use voice input in Claude Desktop, the Codex app or another desktop agent with local MCP support. Check your calendar, build a fantasy NFL app in Orca or prioritize Slack messages.">
</picture>

Connect apps like Slack in your desktop agent. In Earpiece, [choose a default agent](docs/configuration.md), [add voice commands](#add-a-voice-command) or [write an adapter](docs/adapter-authoring.md) for your own CLI or MCP server.

## Get started

Install [Node.js](https://nodejs.org/) 18 or newer on the computer where you keep your projects.

### Codex and other MCP hosts

In the [Codex app](https://developers.openai.com/codex/mcp/), open **Settings → MCP servers → Add server**. Choose **STDIO**, name the server `earpiece` and enter the following command and arguments.

| Field | Value |
| --- | --- |
| Command | `npx` |
| Arguments | `-y`, `earpiece`, `serve` |

Save the server and ask “Which Earpiece adapters are available?” The same command works in [other desktop agents](docs/onboarding.md#which-assistants-work) that support local MCP servers.

### Claude Desktop

Run the installer on macOS or Linux.

```sh
npx earpiece
```

Setup writes `~/.earpiece/config.yaml`, backs up your Claude Desktop config and registers Earpiece. On macOS it asks before installing missing tools with Homebrew. On Linux it lists what to install.

1. Quit and reopen Claude Desktop if setup didn't restart it. Keep it open and leave the computer awake and online.
2. Open a [conversation connected to this computer](https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile).
3. Open the same conversation on your phone, start [voice mode](https://support.claude.com/en/articles/11101966-use-voice-mode) and ask **“Which Earpiece adapters are available?”**

Claude should call `bridge_adapters` and list the adapters and their actions. If it can't, run `npx earpiece check` on the computer and check that the conversation is connected to it.

## Start a coding task

With Codex and tmux installed, replace `my-app` with a folder under `~/workspace` or give the full path.

> Start Codex in tmux in my-app. Find out why checkout returns a 500. Don't change the code yet.

Codex runs in the existing project folder. You can leave the conversation and check back later.

| Say | What Earpiece does |
| --- | --- |
| “What's running?” | `tasks` checks the sessions Earpiece started. |
| “Check in on my-app.” | `check_in` reads the session state and the last 60 lines by default. |
| “Tell Codex in my-app to add a regression test.” | `codex_send` types the follow-up into the same session. |
| “Stop Codex in my-app.” | `codex_stop` closes the session after you confirm. |

For a one-off question, ask your agent to use `codex_ask`. It runs `codex exec` in a read-only sandbox. For a separate worktree, add the repo to [Orca](docs/orca-tools.md) and ask to start the task there.

## Add a voice command

Add `standup` under `commands` in `~/.earpiece/config.yaml`. If setup already added it, edit that entry.

```yaml
commands:
  standup:
    description: Summarize running tasks.
    triggers: ["standup", "what's everyone doing"]
    prompt: Call tasks, then check_in on anything waiting on me. Read one sentence per task.
```

```sh
npx earpiece check
```

Restart your desktop agent and say “standup.” The assistant follows the prompt each time it calls the command. You can also [call a tool with preset arguments](docs/voice-commands.md) or [limit a command to specific projects](docs/project-commands.md).

See [config.example.yaml](config.example.yaml) for more commands and [Configuration](docs/configuration.md) to change the projects folder, default agent or launch command.

### Menu bar app

On an Apple Silicon Mac, install or update the [menu bar app](docs/macos-app.md) with this command.

```sh
npx earpiece app
```

Open **Voice commands** to edit a phrase and choose the projects it applies to. The app checks the config before saving.

[![The ship-check command with my-app, site and api selected and two trigger phrases](assets/screenshots/app-voice-commands.png)](assets/screenshots/app-voice-commands.png)

Open [Status](assets/screenshots/app-status.png) to check the connection or [Projects](assets/screenshots/app-projects.png) to set a repo's default agent.

## How it works

Your desktop agent starts Earpiece over stdio. When you start a task, Earpiece saves the session details in `~/.earpiece/tasks.yaml`. A later call uses that record to find the terminal.

Tool calls are logged to `~/.earpiece/activity.jsonl`, including up to 200 characters of arguments. Set `activityFile: false` to disable logging.

### Adapters

| Adapter | Runs |
| --- | --- |
| `claude` | Claude Code in tmux or a question in print mode |
| `codex` | Codex in tmux or a question with `codex exec` |
| `orca` | Agents and terminals in [Orca projects and worktrees](docs/orca-tools.md) |
| `term` | Other command-line agents in tmux |
| `freefall` | [Screen queries and desktop actions](docs/freefall.md), disabled by default |

Freefall can send screenshots to the assistant or frames to its configured model, even during a dry run. Earpiece asks for approval before starting or stopping a Freefall task, stopping an agent, closing an Orca tab or moving a worktree.

To add a CLI or local MCP server, copy [adapters/_template.ts](adapters/_template.ts). Each action becomes a tool named `<app>_<action>`. See [Writing an adapter](docs/adapter-authoring.md).

## Develop

```sh
git clone https://github.com/TimMikeladze/earpiece.git
cd earpiece
bun install
bun run typecheck
bun run test
```

The tests build the server and use fake CLIs, temporary Git repos and an isolated tmux socket. Run `bun run setup` to register this checkout with Claude Desktop. After edits, run `bun run build` and restart the host.

See [Build the menu bar app](docs/macos-app.md#build-from-source) and [Release](docs/desktop-distribution.md#release).

## Update

```sh
npx earpiece@latest
```

Setup keeps your config edits. See [Onboarding](docs/onboarding.md) for install paths, setup flags and migration from `agentic-voice-relay`.
