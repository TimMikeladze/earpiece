# earpiece

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TimMikeladze/earpiece/main/assets/cover-dark.svg">
  <img src="https://raw.githubusercontent.com/TimMikeladze/earpiece/main/assets/cover-light.svg" width="100%" alt="You speak to a voice assistant app on your phone or computer and hear its spoken reply. The assistant calls an Earpiece tool. An MCP host on your computer, Claude Desktop by default, passes the call to Earpiece over MCP stdio. Earpiece runs its adapters: Orca, tmux, Claude Code, Codex or one you add. Output comes back the same way and the assistant reads it to you.">
</picture>

Control your computer by talking to a voice assistant. Earpiece is a local MCP server. The assistant calls its tools to start coding agents, send them follow-ups, run command-line tools and read back what happened.

It ships adapters for Orca, Claude Code, Codex and any CLI in tmux. Enable [Freefall](#use-freefall) to ask about your screen or control an app without a CLI. An adapter for another app is one file that maps actions to that app's CLI, and a voice command turns a phrase into a multi-step workflow. Your coding agent can write both, so the set of things you can do by voice grows as you use it.

The assistant keeps its other tools during the call. If it can already reach Slack, your browser or your calendar, one spoken request can use those and Earpiece together.

## What you can do with it

- Start an agent on a task in any project. Each one gets its own worktree and branch, so you can start several at once.
- Ask what's running. Tasks that are waiting on you, blocked or finished are read out first.
- Check in on one agent and hear its recent output, then tell it what to do next.
- Ask questions about a codebase. `claude_ask` runs Claude Code in plan mode and doesn't edit anything.
- Add your own phrases, like "brief me" or "wrap up", that run a plan across all your projects.
- Add an adapter for any app with a CLI. Its actions become tools the assistant can call.

## Getting started

You need Node.js 18 or newer and Claude Desktop or another MCP host that runs local servers. The built-in adapters use Orca or tmux. The installer runs on macOS and Linux. On Windows, register the server with your MCP host by hand, as in [Which assistants work](#which-assistants-work). I haven't tested Windows.

1. Run the installer:

   ```bash
   npx earpiece
   ```

   On macOS it asks before installing anything missing with Homebrew. On Linux it lists what's missing for your package manager. Then it writes `~/.earpiece/config.yaml`, registers Earpiece with Claude Desktop (after backing up its config), checks that Earpiece starts, and on macOS offers to restart Claude Desktop.

2. Quit and reopen Claude Desktop if setup didn't restart it. It has to stay open for Earpiece to answer.
3. Start a voice conversation with Claude, on the computer or on your phone, and say "What's running?". On a first run nothing is running yet.
4. Start a task in one of your projects: "Find why checkout returns 500 in my-app. Don't change code yet." Then ask "Check in on my-app" to hear what the agent is doing.
5. Add your own phrases. Copy a recipe such as "brief me" from [config.example.yaml](config.example.yaml) into `~/.earpiece/config.yaml`, run `npx earpiece check`, and restart Claude Desktop.

Run the installer again to update. Your config edits are kept. Earpiece used to be called agentic-voice-relay. Setup moves an old install to `~/.earpiece` and replaces its Claude Desktop entry. [Onboarding](docs/onboarding.md) lists each step.

```bash
npx earpiece --yes                # accept every default and install missing tools
npx earpiece --no-install         # never run installers
npx earpiece check                # start Earpiece against your config and report errors
npx github:TimMikeladze/earpiece  # run the latest main instead of the npm release
```

To have your coding agent do the setup instead, install the skill:

```bash
npx skills add TimMikeladze/earpiece -g
```

Then ask it to "set up Earpiece". The same skill adds voice commands and edits your config later, so you can ask it for a new phrase instead of writing the YAML.

## Which assistants work

Earpiece speaks MCP over stdio, so the assistant's app has to run local MCP servers. Setup registers Earpiece with Claude Desktop. Claude's voice mode reaches it on that computer, and on your phone while Claude Desktop is open there. Setup writes the registration to `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS and `~/.config/Claude/claude_desktop_config.json` on Linux.

Any other MCP host that starts a local command can run it too. Point the host at the installed server, using the absolute path to your home folder:

```json
{ "command": "node", "args": ["/home/<you>/.earpiece/app/dist/server.js"] }
```

ChatGPT only connects to remote MCP servers over SSE or streamable HTTP ([OpenAI developer mode](https://developers.openai.com/api/docs/guides/developer-mode)). Earpiece doesn't serve HTTP yet, so ChatGPT can't reach it.

## Use Freefall

Install the [Freefall CLI](https://github.com/walidboulanouar/freefall#command-line) separately. With `freefall` on your PATH, run

```bash
npx github:TimMikeladze/earpiece setup --freefall --no-install
```

Setup checks which tools `freefall mcp` provides and saves the executable path. Restart Claude Desktop and say "List my Freefall tasks". This checks the connection without taking a screenshot. For live input, open Freefall and grant permissions in the app.

- "What does the dialog on my screen say?" sends the current JPEG to your assistant.
- "Preview scrolling down in Freefall" starts a dry run after you approve. It can read the screen and send frames to the configured model. It won't scroll.
- "Check in on desktop" reads the latest notes for a single matching task. If several match, use the task name or Earpiece ID.

Freefall is off by default, including with `--yes`. Earpiece starts it on demand. A second Claude Desktop registration is unnecessary. See [modes, privacy and voice commands](docs/freefall.md).

## Example

One 25-minute call from a phone, nothing typed:

- "What's overdue?" The assistant reads the to-do list, closes what's done and moves the rest.
- "What blocks launching my-app?" `claude_ask` reads the docs and code and lists the blockers.
- "Keep replies short and send all code work through Orca." An agent adds that to Earpiece's `instructions`. It applies after the MCP host restarts.
- "Audit my-app for production, add landing page sections to my-site, and port my-web to Expo with Codex." Three agents start, each on its own worktree and branch.
- "What's running?" Agents waiting on you are read out first.

## Things to say

| Say | What happens |
|---|---|
| "Find why checkout returns 500 in my-app. Don't change code yet." | An agent investigates on a new branch and writes up the cause. |
| "Tell the my-app agent to keep the current colors." | `orca_send` types it into that agent's terminal. |
| "Check in on the audit." | `check_in` reads the agent's state and last 60 lines of output. |
| "Stop the Expo agent." | Closes its terminal after you say yes. |
| "Brief me" | Tasks waiting on you, red CI, PRs to review, across every project. |
| "Build dark mode in my-app" | An agent writes a spec and opens a draft PR, then the assistant offers to build independent pieces in parallel. |
| "Wrap up" | One line per finished task with its PR link, then asks which sessions to stop. |

The last three are recipes from [config.example.yaml](config.example.yaml). Copy them into your config. "Brief me" needs `gh` logged in.

## How it works

Earpiece only sees tool calls. The assistant does the listening and talking, and chooses tools from their descriptions and Earpiece's instructions. Each task you start is recorded in `~/.earpiece/tasks.yaml`, so `tasks` and `check_in` can find it later. Orca, tmux and Freefall own the sessions themselves.

Stopping an agent, closing a tab and moving a worktree need your yes. Orca tools need an explicit project, worktree or terminal, and the assistant asks when it's unclear.

## Configure

Edit `~/.earpiece/config.yaml`, then restart the MCP host (quit and reopen Claude Desktop). All settings are optional. Paths can start with `~/` or be relative to the YAML file. Every key, with its default:

```yaml
# Agent Orca starts for a new task: claude, codex, opencode, ...
# Default: the agent Orca reports as its own default.
defaultAgent: claude

# Base folder for plain project names in the Claude Code, Codex and tmux tools.
projectsRoot: ~/workspace

# Maximum characters of tool output returned to the assistant.
maxOutput: 20000

# Allow screen observation and approved GUI tasks through the Freefall CLI.
freefall: false

# Task registry used by tasks and check_in.
stateFile: ~/.earpiece/tasks.yaml

# Folder of compiled adapters to load next to the built-in ones.
adaptersDir: ./adapters

# Executable paths. Without one, Earpiece searches PATH, Homebrew and your login shell.
binaries:
  orca: /usr/local/bin/orca
  claude: ~/.local/bin/claude

# Per project. Keys are Orca repo names, IDs or paths.
projects:
  my-app:
    defaultAgent: codex
    # Shell command that starts the agent, instead of Orca's launcher. Runs through your login shell
    launchCommand: my-launcher
    # Parent directory for new worktrees. <name> or {name} places the task's slug
    worktreeRoot: ~/workspace/my-app-wt-<name>

# Added to the instructions the assistant receives.
instructions: |
  Keep spoken replies to one sentence.
# append (default) or replace
instructionsMode: append

# Voice commands. Each one becomes a tool the assistant calls when you say a trigger.
commands:
  standup:
    description: Summarize every running task.
    triggers: ["standup", "what's everyone doing"]
    # Returned to the assistant, which follows it. Use tool + args instead to run an existing tool
    prompt: Call tasks, then check_in on anything waiting on me. One sentence per task.
```

A requested agent takes precedence over the project's agent, the global agent, and Orca's default. The installer adds a `$schema` line pointing at [config.schema.json](config.schema.json), so editors with the YAML language server autocomplete keys and flag type errors.

```bash
npx earpiece check   # validate the config and name any bad field
```

[Configuration](docs/configuration.md) covers launch commands, instructions, voice commands, environment overrides, and the recipes in [config.example.yaml](config.example.yaml).

## Adapters

These ship with Earpiece:

| Adapter | What it runs |
|---|---|
| `orca` | Orca projects, worktrees, agents and terminals |
| `claude` | Claude Code tasks in tmux and read-only questions in print mode |
| `codex` | Codex tasks in tmux and read-only questions in exec mode |
| `term` | Any command-line agent in tmux |
| `freefall` | Optional screen questions and desktop tasks through `freefall mcp` |

`tasks`, `check_in` and `bridge_adapters` come from Earpiece itself. [Orca tools](docs/orca-tools.md) lists each Orca tool and its arguments.

To drive another app, copy `adapters/_template.ts`, set `bin` to the app's executable and map each action to its arguments. Each action becomes a tool named `<app>_<action>`. Load adapters from outside this repo with `adaptersDir`. [Adapter authoring](docs/adapter-authoring.md) has the details, and a coding agent can follow it to write one for you.

## Develop

```bash
bun install
bun run setup   # the same wizard, registering this checkout in place
```

After a code change, run `bun run build` and restart the MCP host. The build also regenerates `config.schema.json` from the zod schema in `config.ts`. `bun run test` runs the suite against fake CLIs, temporary Git repositories and an isolated tmux socket. `bun run typecheck` checks types without building. [The implementation plan](docs/PLAN.md) documents the runtime and tool contracts.

### Release

```bash
bun run release   # pick the next version, then commit "chore: release vX.Y.Z", tag and push
npm publish       # typecheck, test, build and publish earpiece (prompts for OTP)
```

Run both from `main`. `prepublishOnly` runs the typecheck and the test suite, and `prepare` builds `dist` and `config.schema.json` before npm packs them.
