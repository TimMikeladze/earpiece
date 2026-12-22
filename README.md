<h1 align="center"><img src="assets/logo/earpiece.svg" width="420" alt="Earpiece"></h1>

Earpiece lets you talk to Claude Desktop, the Codex app or any desktop agent that can call local MCP tools, and have it start coding tasks, check on builds or run your own scripts on your computer. Open the same conversation on your phone and you can do it from voice mode.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/voice-dark.svg">
  <img src="./assets/voice-light.svg" width="100%" alt="Use voice input in Claude Desktop, the Codex app or another desktop agent with local MCP support. Check your calendar, build a fantasy NFL app in Orca or prioritize Slack messages.">
</picture>

## Get started

Install [Node.js](https://nodejs.org/) 18 or newer on the computer where you keep your projects.

### Claude Desktop

On macOS or Linux, run the installer.

```sh
npx earpiece
```

Setup writes `~/.earpiece/config.yaml`, backs up your Claude Desktop config and registers Earpiece. On macOS it asks before installing missing tools with Homebrew. On Linux it lists what to install.

1. Quit and reopen Claude Desktop if setup didn't restart it.
2. Open a [conversation connected to this computer](https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile).
3. Open the same conversation on your phone, start [voice mode](https://support.claude.com/en/articles/11101966-use-voice-mode) and ask **“Which Earpiece adapters are available?”**

Claude should call `bridge_adapters` and list each adapter and its actions. If it doesn't, run `npx earpiece check` on the computer and make sure the conversation is connected to it. Voice from your phone only works while the computer is awake, online and has Claude Desktop open.

### Codex and other MCP hosts

In the [Codex app](https://developers.openai.com/codex/mcp/), open **Settings → MCP servers → Add server**, choose **STDIO** and name the server `earpiece`.

| Field | Value |
| --- | --- |
| Command | `npx` |
| Arguments | `-y`, `earpiece@latest`, `serve` |

Keep `@latest`. Without it, `npx` keeps running the version it downloaded first.

Save it and ask “Which Earpiece adapters are available?” The same command works in [other desktop agents](docs/onboarding.md#which-assistants-work) that run local MCP servers.

## Start a coding task

With Codex and tmux installed, say this. Replace `my-app` with a folder under `~/workspace` or give the full path.

> Start Codex in tmux in my-app. Find out why checkout returns a 500. Don't change the code yet.

Codex runs in the existing project folder. You can leave the conversation and check back later.

| Say | What Earpiece does |
| --- | --- |
| “What's running?” | `tasks` lists the sessions Earpiece started. |
| “Check in on my-app.” | `check_in` reads the session state and the last 60 lines. |
| “Tell Codex in my-app to add a regression test.” | `codex_send` types the follow-up into the same session. |
| “Stop Codex in my-app.” | `codex_stop` closes the session after you confirm. |

For a one-off question, ask for `codex_ask`. It runs `codex exec` in a read-only sandbox. To work in a separate worktree, add the repo to [Orca](docs/orca-tools.md) and ask to start the task there.

Apps you connect in your desktop agent, like Slack or a calendar, work in the same conversation.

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

Restart your desktop agent and say “standup.” The assistant follows the prompt each time it calls the command. A command can also [call a tool with preset arguments](docs/voice-commands.md) or [apply only to some projects](docs/project-commands.md).

See [config.example.yaml](config.example.yaml) for more commands and [Configuration](docs/configuration.md) to change the projects folder, default agent or launch command.

## Menu bar app

On an Apple Silicon Mac, install or update the [menu bar app](docs/macos-app.md).

```sh
npx earpiece app
```

The app goes in `~/Applications`. Open **Voice commands** to edit a phrase and choose the projects it applies to. The app checks the config before saving.

[![The ship-check command with my-app, site and api selected and two trigger phrases](assets/screenshots/app-voice-commands.png)](assets/screenshots/app-voice-commands.png)

Open [Status](assets/screenshots/app-status.png) to check the connection to Claude Desktop or Codex or [Projects](assets/screenshots/app-projects.png) to set a repo's default agent.

## Let an agent edit the config

Setup links the [Earpiece skill](skills/earpiece/SKILL.md) into `~/.claude/skills` for Claude Code. For other agents, install it with the skills CLI.

```sh
npx skills add TimMikeladze/earpiece
```

Then ask for the change.

> Add an Earpiece voice command called ship-check that runs the tests in my-app and reads me the first failure.

The skill covers setup, voice commands, project defaults and missing tools in Claude Desktop.

## Command line

```sh
npx earpiece                  # Install tools, write the config and register with Claude Desktop
npx earpiece --yes            # Accept every default and install missing tools without asking
npx earpiece --no-install     # Never run installers
npx earpiece --freefall       # Enable the installed Freefall CLI for screen access and desktop tasks
npx earpiece check [path]     # Start Earpiece against a config file and report errors
npx earpiece serve            # Run the MCP server on stdio (what the MCP host runs)
npx earpiece app              # Install the menu bar app and open it (Apple Silicon Macs)
npx earpiece uninstall        # List what goes, then remove Earpiece
npx earpiece --help           # List all commands
```

## How it works

Your desktop agent starts Earpiece over stdio. When you start a task, Earpiece saves the session details in `~/.earpiece/tasks.yaml`. Later calls use that record to find the terminal.

Tool calls are logged to `~/.earpiece/activity.jsonl` with up to 200 characters of arguments. Set `activityFile: false` to turn logging off.

| Adapter | Runs |
| --- | --- |
| `claude` | Claude Code in tmux or a question in print mode |
| `codex` | Codex in tmux or a question with `codex exec` |
| `orca` | Agents and terminals in [Orca projects and worktrees](docs/orca-tools.md) |
| `term` | Other command-line agents in tmux |
| `freefall` | [Screen queries and desktop actions](docs/freefall.md), off by default |

Earpiece asks for approval before starting or stopping a Freefall task, stopping an agent, closing an Orca tab or moving a worktree. Freefall can send screenshots to the assistant, or frames to its configured model, even during a dry run.

To add your own CLI or local MCP server, copy [adapters/_template.ts](adapters/_template.ts). Each action becomes a tool named `<app>_<action>`. See [Writing an adapter](docs/adapter-authoring.md).

## Build from source

Requires [Bun](https://bun.sh/). Tests that drive tmux are skipped when tmux isn't installed.

```sh
git clone https://github.com/TimMikeladze/earpiece.git
cd earpiece
bun install
bun run typecheck
bun run test
```

The tests build the server and use fake CLIs, temporary Git repos and an isolated tmux socket. `bun run setup` registers this checkout with Claude Desktop. After an edit, run `bun run build` and restart the host.

See [Build the menu bar app](docs/macos-app.md#build-from-source) and [Release](docs/desktop-distribution.md#release).

## Update

```sh
npx earpiece@latest
```

Setup keeps your config edits. Rerun `npx earpiece@latest app` to update the menu bar app. A Codex entry with `earpiece@latest` updates when Codex restarts. See [Onboarding](docs/onboarding.md) for install paths, setup flags and migrating from `agentic-voice-relay`.

## Uninstall

```sh
npx earpiece@latest uninstall
```

It lists what it removes and asks first: the Claude Desktop and Codex registrations, the skill link, the menu bar app and the installed copy. It keeps your config, voice commands and logs in `~/.earpiece` unless you say yes to deleting them or pass `--purge`. In another MCP host, delete the server yourself.

Backups of the Claude Desktop config stay next to it as `claude_desktop_config.json.bak.<timestamp>`.

## License

[MIT](LICENSE)
