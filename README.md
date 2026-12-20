# earpiece

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/cover-dark.svg">
  <img src="./assets/cover-light.svg" width="100%" alt="Your phone and computer can be on different networks. Claude links your devices over the internet. Keep Claude Desktop open with Earpiece connected locally via MCP. Ask for a meeting briefing, save brainstorming notes as Markdown, or start a pickup basketball app in Orca and deploy it to Vercel. Earpiece also connects to desktop apps via Freefall and your own tools.">
</picture>

**Talk to your computer from anywhere.** Your phone can be on cellular while your computer is on Wi-Fi at home. Claude handles the connection between your devices over the internet. Earpiece runs locally on your computer.

Keep your computer awake and online with Claude Desktop open and Earpiece connected via MCP. On your phone, open the same connected conversation and start voice mode.

Claude can use Slack, Gmail and Google Calendar alongside the desktop apps, coding agents and scripts you’ve connected through Earpiece.

- “Catch me up before my next meeting.” A [meeting briefing](docs/voice-commands.md#meeting-briefing) combines your calendar, email and chat with updates from local projects.
- “Let’s start a brainstorming session.” The [brainstorm preset](docs/voice-commands.md#brainstorming-session) asks one question at a time and saves ideas, decisions and next steps in a Markdown file on your computer.
- “Let’s build a pickup basketball app. Start a new project in Orca. Deploy it to Vercel.” The [Orca adapter](docs/orca-tools.md) starts the agent in a repo you’ve added to Orca. The agent needs access to Vercel to deploy.
- “What’s on my screen?” With [Freefall enabled](#use-freefall), your assistant can read a dialog or carry out an approved desktop task.
- “Run my morning routine.” Define a [voice command](docs/voice-commands.md) that combines tools, or [add an adapter](docs/adapter-authoring.md) for your own app.

## Getting started

You need Node.js 18 or newer and Claude Desktop or another MCP host that runs local servers. Install Orca or tmux for coding sessions. Screen access requires the optional Freefall CLI. The installer runs on macOS and Linux. On Windows, register the server with your MCP host by hand, as in [Which assistants work](#which-assistants-work). I haven't tested Windows.

1. Run the installer. For desktop control, follow [Use Freefall](#use-freefall) instead.

   ```bash
   npx earpiece
   ```

   On macOS it asks before installing anything missing with Homebrew. On Linux it lists what's missing for your package manager. Then it writes `~/.earpiece/config.yaml`, registers Earpiece with Claude Desktop (after backing up its config), checks that Earpiece starts, and on macOS offers to restart Claude Desktop. On Apple Silicon Macs it also offers to install the [menu bar app](#menu-bar-app).

2. Quit and reopen Claude Desktop if setup didn't restart it. It has to stay open for Earpiece to answer.
3. In Claude Desktop, connect a conversation to this computer. Open the same conversation on your phone and ask in voice mode, “Which Earpiece adapters are available?” Claude should call `bridge_adapters` and read back the list.
4. Start a task in one of your projects. Try "Find why checkout returns 500 in my-app. Don't change code yet." Ask "Check in on my-app" to hear what the agent is doing.
5. Add your own phrases. Copy a recipe such as "brief me" from [config.example.yaml](config.example.yaml) into `~/.earpiece/config.yaml`, [check the config](#configure) and restart Claude Desktop.

Run the installer again to update. Your config edits are kept. Earpiece used to be called agentic-voice-relay. Setup moves an old install to `~/.earpiece` and replaces its Claude Desktop entry. [Onboarding](docs/onboarding.md) lists each step.

```bash
npx earpiece --yes                # accept every default and install missing tools
npx earpiece --no-install         # never run installers
npx earpiece check                # start Earpiece against your config and report errors
npx earpiece app                  # install or update the menu bar app (Apple Silicon Macs)
npx github:TimMikeladze/earpiece  # run the latest main instead of the npm release
```

You can also install the setup skill for your coding agent.

```bash
npx skills add TimMikeladze/earpiece -g
```

Then ask it to "set up Earpiece". The same skill adds voice commands and edits your config later, so you can ask it for a new phrase instead of writing the YAML.

## Which assistants work

Earpiece speaks MCP over stdio, so the assistant's app has to run local MCP servers. Setup registers Earpiece with Claude Desktop. It writes the registration to `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS and `~/.config/Claude/claude_desktop_config.json` on Linux.

For [voice mode on your phone](https://support.claude.com/en/articles/11101966-use-voice-mode), use a conversation that supports [local connectors through Claude Desktop](https://support.claude.com/en/articles/15520349-use-claude-cowork-on-web-desktop-and-mobile). If Claude can’t list Earpiece’s adapters, check that the conversation is connected to the right computer and [Earpiece is running in Claude Desktop](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop).

Other MCP hosts that start a local command can run Earpiece too. For remote access, use a host that can pair devices and make local tools available to your phone. Earpiece needs no port forwarding or public server. Point the host at the installed server using an absolute path.

```json
{ "command": "node", "args": ["/home/<you>/.earpiece/app/dist/server.js"] }
```

ChatGPT only connects to remote MCP servers over SSE or streamable HTTP ([OpenAI developer mode](https://developers.openai.com/api/docs/guides/developer-mode)). Earpiece doesn't serve HTTP yet, so ChatGPT can't reach it.

## Use Freefall

Earpiece calls `freefall mcp`. The CLI can preview actions on its own. Live control also needs the Freefall app running. Setup leaves Freefall off by default, even with `--yes`.

### Install on an Apple silicon Mac

1. Build the [Freefall app and CLI](https://github.com/walidboulanouar/freefall#install) together. You need macOS 14 or newer, Apple’s Command Line Tools and either `uv` or Python 3.11 or newer. If you already have the CLI on your PATH, skip to step 3.

   ```bash
   git clone https://github.com/walidboulanouar/freefall.git ~/freefall
   make -C ~/freefall app
   open ~/freefall/app/build/Freefall.app
   ```

2. In Freefall, choose a model and review where frames go. In System Settings → Privacy & Security, grant **Freefall** Screen Recording and Accessibility. Enable Microphone for voice input in Freefall. Keep the checkout in place. The app uses its Python environment.

3. Enable the adapter using Earpiece from GitHub. The PATH change applies to this command only. Setup checks Freefall’s MCP tool list and saves the CLI path in `~/.earpiece/config.yaml`.

   ```bash
   PATH="$HOME/freefall/.venv/bin:$PATH" npx github:TimMikeladze/earpiece setup --freefall --no-install
   ```

4. Restart Claude Desktop and say **“List my Freefall tasks.”** This checks the connection without taking a screenshot. You only need the Earpiece registration.

### Try a desktop task

Say “Preview scrolling down in Freefall.” After you approve the prompt and mode, `freefall_start_task` starts the preview. Ask “Check in on desktop” to hear the notes. A completed dry run means the preview finished. For live input, request Background or Drive explicitly. Freefall also requires consent in the app for Drive.

**Screen access** can send a JPEG to your assistant or frames to Freefall’s configured model, even during a dry run. Earpiece keeps screenshots out of the task registry. See [Freefall modes, permissions and voice commands](docs/freefall.md) for manual setup and how to disable the adapter.

## One call across your apps

Here’s an example with Google Calendar, Gmail and Slack connected to Claude Desktop. The computer running Earpiece has the checkout project in Orca and the optional Freefall adapter enabled.

> **You** “Catch me up before my next meeting.”
>
> **Claude** “You’re meeting the launch team in 20 minutes. Support emailed about failed payments. The team’s asking in Slack whether we can still launch today.”
>
> **You** “I left the failed order open on my Mac. Read me the error.”
>
> **Claude** “It says the payment went through, but the order timed out.”
>
> **You** “Get Codex on that in checkout. Draft a reply for the team and read it back before you send it.”

Claude checks the connected services directly. Earpiece uses Freefall to read the screen and Orca to start Codex. You can use another MCP host with its own connections, too.

## From a 25-minute phone call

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
| "Is the sign-in dialog still open?" | `freefall_decide` asks the configured decision model a yes/no question about the screen. |
| "Read the dialog to me." | `freefall_observe` returns the current JPEG to the assistant. |
| "Stop Freefall." | After approval, `freefall_stop` cancels the current task and pending commands across the connected session. |
| "Brief me" | Tasks waiting on you, red CI, PRs to review, across every project. |
| "Build dark mode in my-app" | An agent writes a spec and opens a draft PR, then the assistant offers to build independent pieces in parallel. |
| "Wrap up" | One line per finished task with its PR link, then asks which sessions to stop. |

The Freefall examples require [setup](#use-freefall). The last three are recipes from [config.example.yaml](config.example.yaml). Copy them into your config. "Brief me" needs `gh` logged in.

## How it works

Your assistant handles voice and its own app connections. The MCP host starts Earpiece over stdio and discovers the tools available on your computer. A [voice command](docs/voice-commands.md) can combine both sets of tools. For screen questions and approved desktop actions, Earpiece starts `freefall mcp` on demand and reuses the connection.

`tasks` reads `~/.earpiece/tasks.yaml` and checks each recorded session with Orca, tmux or Freefall. `check_in` returns recent output or Freefall notes. A Freefall task that ends with a question shows up as `waiting on you`. Use `freefall_status` without an ID to include tasks started outside Earpiece in the current Freefall session.

Starting or stopping a Freefall task, stopping an agent, closing a tab and moving a worktree need your approval. Orca tools require an explicit target.

## Configure

Edit `~/.earpiece/config.yaml`, then restart the MCP host (quit and reopen Claude Desktop). All settings are optional. Paths can start with `~/` or be relative to the YAML file. The example includes overrides for a project named `my-app`.

```yaml
# Agent Orca starts for a new task: claude, codex, opencode, ...
# Default: the agent Orca reports as its own default.
defaultAgent: claude

# Base folder for plain project names in the Claude Code, Codex and tmux tools.
projectsRoot: ~/workspace

# Maximum characters per text block. Images pass through intact.
maxOutput: 20000

# Allow screen observation and approved GUI tasks through the Freefall CLI.
freefall: false

# Task registry used by tasks and check_in.
stateFile: ~/.earpiece/tasks.yaml

# One JSON line per tool call, read by the menu bar app's status check and icon. false turns it off.
activityFile: ~/.earpiece/activity.jsonl

# Optional alternate folder of compiled adapters. Replaces the default directory.
# adaptersDir: ./adapters

# Executable paths. Without one, Earpiece searches PATH, Homebrew and your login shell.
binaries:
  orca: /usr/local/bin/orca
  claude: ~/.local/bin/claude
  freefall: ~/freefall/.venv/bin/freefall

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
node ~/.earpiece/app/dist/cli.js check   # use the installed version
bun run check-config                     # from a development checkout
```

A voice command with `projects: [my-app, site]` only works on those repos. With one entry you don't have to say the project; with several the assistant picks one. See [Voice commands per project](docs/project-commands.md).

[Configuration](docs/configuration.md) covers launch commands, instructions, voice commands, environment overrides, and the recipes in [config.example.yaml](config.example.yaml).

## Menu bar app

`desktop/` is a macOS menu bar app. It checks that a call would get through (awake, lid, network, Claude Desktop, registration, config) and shows a banner in every section when one fails, shows when voice is acting or reading the screen, and edits voice commands, running `earpiece check` before it saves.

Status lists each check with its fix. Test from your phone confirms a call reaches this Mac.

<img src="./assets/screenshots/app-status.png" width="100%" alt="The Earpiece window on Status: Ready for calls, with Phone reaches this Mac not checked yet and seven passing checks, from Mac stays awake to Config applied.">

Voice commands edits `commands` without YAML. This one is tied to three projects, so the assistant picks one from what you say.

<img src="./assets/screenshots/app-voice-commands.png" width="100%" alt="The Voice commands section with ship-check selected. Its Projects row has my-app, site and api toggled on, and its trigger phrases are is <project> ready to ship and can we ship <project>.">

Projects sets the agent, launch command and worktree folder per repo, and lists the voice commands tied to it.

<img src="./assets/screenshots/app-projects.png" width="100%" alt="The Projects section with my-app selected: default agent claude, a launch command, a worktree root, and two voice commands, ship-check and my-app-task, with Add existing command and New command.">

```bash
npx earpiece app
```

This copies `Earpiece.app` to `~/Applications` (or replaces a copy in `/Applications`) and opens it. It downloads the app (about 28 MB) from the GitHub release for the installed `earpiece` version and checks it against the SHA-256 in the package's `macos/app.json`. Run it again after an update; it replaces the app when the build differs and restarts it. The app checks npm every 6 hours and shows an Update card in its sidebar when a newer version is out. Set `EARPIECE_MENU_BAR_APP` to install another build, such as `desktop/build/stable-macos-arm64/Earpiece.app`.

To work on the app:

```bash
cd desktop
bun install
bun run dev
```

`bun run build` writes the app to `desktop/build/stable-macos-arm64/` and a DMG to `desktop/artifacts/`. Without `ELECTROBUN_DEVELOPER_ID` set the app is unsigned, so Gatekeeper blocks the DMG's copy; right-click it and choose Open. [Shipping the menu bar app through npm](docs/desktop-distribution.md) covers signing, and [the macOS app design](docs/macos-app.md) covers each check and how the report is built.

## Adapters

| Adapter | What it runs |
|---|---|
| `orca` | Orca projects, worktrees, agents and terminals |
| `claude` | Claude Code tasks in tmux and read-only questions in print mode |
| `codex` | Codex tasks in tmux and read-only questions in exec mode |
| `term` | Any command-line agent in tmux |
| `freefall` | Optional screen questions and desktop tasks through `freefall mcp` |

`tasks`, `check_in` and `bridge_adapters` come from Earpiece itself. [Orca tools](docs/orca-tools.md) lists each Orca tool and its arguments.

To drive another app, copy `adapters/_template.ts`, set `bin` to the app's executable and map each action to its arguments. For another local MCP server, call `ctx.mcp` from the action. Each action becomes a tool named `<app>_<action>`. Load adapters from outside this repo with `adaptersDir`. [Adapter authoring](docs/adapter-authoring.md) has the details, and a coding agent can follow it to write one for you.

## Develop

```bash
bun install
bun run setup   # register this checkout in place
bun run cover   # regenerate both README diagrams after editing assets/cover.mjs
```

After a code change, run `bun run build` and restart the MCP host. The build also regenerates `config.schema.json` from the zod schema in `config.ts`. `bun run test` runs the suite against fake CLIs, a simulated Freefall MCP server, temporary Git repositories and an isolated tmux socket. `bun run typecheck` checks types without building. [The implementation plan](docs/PLAN.md) documents the runtime and tool contracts.

### Release

```bash
bun run release   # pick the next version for earpiece and the menu bar app, commit, tag and push
npm publish       # typecheck, test, build the app, upload it to the GitHub release and publish earpiece (prompts for OTP)
```

Run them from `main` on an Apple Silicon Mac. `prepublishOnly` runs the typecheck and the test suite, builds the desktop app, packs it as `Earpiece-<version>-macos-arm64.tar.xz`, uploads it and the DMG to the `v<version>` GitHub release with `gh` (creating the release if needed) and writes `macos/app.json` with the URL and SHA-256. It refuses an app whose version doesn't match `package.json`. With `ELECTROBUN_DEVELOPER_ID` set, the build is signed and it also refuses an app that `spctl` doesn't report as `Notarized Developer ID`; without it the app ships unsigned. `prepare` builds `dist` and `config.schema.json` before npm packs them.
