<h1 align="center"><img src="desktop/icon.iconset/icon_128x128.png" width="64" alt=""><br>Earpiece</h1>

Use Claude’s voice mode on your phone to run Claude Code or Codex on your computer. You can start a task, ask how it’s going, answer the agent’s questions or stop the session.

Earpiece runs locally as an MCP server for Claude Desktop. Keep your computer awake and online with Claude Desktop open. Claude handles the connection, so you can use cellular data without opening a port on your computer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/cover-dark.svg">
  <img src="assets/cover-light.svg" width="100%" alt="Claude connects your phone to Claude Desktop over the internet. Desktop calls Earpiece locally over MCP. Earpiece starts agents through tmux or Orca.">
</picture>

## Get started

Run this on the computer where you keep your projects. Setup requires Node.js 18 or newer on macOS or Linux.

```sh
npx earpiece
```

Setup writes `~/.earpiece/config.yaml`, backs up your Claude Desktop config and registers Earpiece. On macOS it asks before installing missing tools with Homebrew. On Linux it lists what to install.

1. Quit and reopen Claude Desktop if setup didn't restart it. Keep it open and leave the computer awake and online.
2. Open a [conversation connected to this computer](https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile).
3. Open the same conversation on your phone, start [voice mode](https://support.claude.com/en/articles/11101966-use-voice-mode) and ask **“Which Earpiece adapters are available?”**

Claude should call `bridge_adapters` and list the adapters and their actions. If it can't, run `npx earpiece check` on the computer and check that the conversation is connected to it. [Other MCP hosts](docs/onboarding.md#which-assistants-work) need to run a local command over stdio.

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

For a one-off question, ask Claude to use `codex_ask`. It runs `codex exec` in a read-only sandbox. For a separate worktree, add the repo to [Orca](docs/orca-tools.md) and ask to start the task there.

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

Restart Claude Desktop and say “standup.” The assistant follows the prompt each time it calls the command. You can also [call a tool with preset arguments](docs/voice-commands.md) or [limit a command to specific projects](docs/project-commands.md).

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

Claude Desktop starts Earpiece over stdio. When you start a task, Earpiece saves the session details in `~/.earpiece/tasks.yaml`. A later call uses that record to find the terminal.

```mermaid
sequenceDiagram
    participant C as Claude Desktop
    participant E as Earpiece
    participant T as tmux
    C->>E: codex_start_task
    E->>T: Start Codex in my-app
    T-->>E: Session name
    E-->>C: Task details
    C->>E: check_in
    E->>T: Read the pane
    T-->>E: Recent output
    E-->>C: State and output
```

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
