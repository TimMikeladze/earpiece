# Configuration

The config lives at `~/.earpiece/config.yaml`. It's read when the MCP host (Claude Desktop by default) starts Earpiece, so restart the host after an edit.

See the [example settings](#example-settings) or the [schema](../config.schema.json) for supported keys.

`EARPIECE_HOME` moves the whole directory (config, task registry and copied app). To register a config file somewhere else, run setup with `EARPIECE_CONFIG=/path/to/config.yaml` set. The `EARPIECE_DEFAULT_AGENT`, `EARPIECE_PROJECTS_ROOT`, `EARPIECE_ADAPTERS`, `EARPIECE_MAX_OUTPUT` and adapter `*_BIN` environment overrides still work.

Each tool call is appended to `~/.earpiece/activity.jsonl` as one JSON line: tool, arguments clipped to 200 characters, outcome (`ok`, `error`, `refused`, `invalid`) and duration. Images are counted, never written. The file is mode 0600 and rotates to `activity.1.jsonl` at 5 MB. The [menu bar app](macos-app.md) reads it to check that your phone reaches this Mac and to show when voice is acting. Set `activityFile` to move it or `false` to turn it off; `EARPIECE_ACTIVITY_FILE` overrides the config, and `EARPIECE_ACTIVITY_FILE=off` disables it.

To check a config without restarting the host:

```bash
npx earpiece check   # or bun run check-config in a clone. Pass a path to check another file
```

The server refuses to start on a config error such as an unknown tool or an undeclared placeholder, and `check` names the field.

## Start agents with your own command

`launchCommand` replaces Orca's launcher for a project. Write the command the way you'd type it in a terminal, without the prompt:

```yaml
projects:
  my-app:
    # A function in ~/.zshrc that starts Claude Code on the work account
    launchCommand: claude-work
```

Earpiece opens an Orca terminal in the worktree and runs this line in it:

```sh
"${SHELL:-/bin/sh}" -lic 'claude-work "$1"' launchCommand '<prompt>'
```

Your shell starts as a login and interactive shell, the same mode as Orca's own terminals, so functions and aliases from `~/.zshrc` or `~/.bash_profile` resolve. The prompt arrives as one argument, whatever quotes, `$` or newlines it contains. The shell has to be zsh, bash, ksh or sh. fish isn't supported.

Asking for a different agent than the project's uses Orca's launcher instead. [Launch command shell](launch-command-shell.md) explains the line and its limitations.

## Custom instructions

Earpiece doesn't hear you. The assistant picks tools from Earpiece's instructions and tool descriptions, so that's where customization goes.

`instructions` is appended to Earpiece's built-in instructions:

```yaml
instructions: |
  Keep spoken replies to one sentence.
  "The dashboard" means the my-app project.
  Ask before starting more than three tasks at once.
# Optional - Drop the built-in text and use only yours
# instructionsMode: replace
```

The built-in text covers tool choice, approval and target rules. With `instructionsMode: replace` you have to restate whatever of that you still want.

## Voice commands

`commands` adds tools of your own. The key is the tool name. The assistant calls the tool when you say one of its `triggers`. A command can be one tool call with preset arguments or a whole workflow written as a prompt.

```yaml
commands:
  # Returns the prompt to the assistant, which follows it
  standup:
    description: Summarize every running task.
    triggers: ["standup", "what's everyone doing"]
    prompt: Call tasks, then check_in on anything waiting on me. One sentence per task.

  # Runs an existing tool with preset arguments
  look-into:
    description: Start an agent investigating a problem in a project.
    triggers: ["look into <problem> in <project>"]
    params:
      problem: The problem, in the user's words
      project: Orca project name
      agent: { description: Agent ID, optional: true }
    tool: orca_start_task
    args:
      project: "{project}"
      prompt: Look into {problem}. Find the cause and write up what you found with a proposed fix. Don't change code yet.
      agent: "{agent}"
```

Say "standup" or "look into the slow dashboard in my-app". `{name}` placeholders in `prompt` and `args` are filled from `params`. Every param is a string and required unless `optional: true`. An optional param you don't give is dropped from `args`, so the tool's own default applies.

`projects` ties a command to projects. With one, you don't have to say it:

```yaml
commands:
  monorepo-task:
    description: Start a task in the monorepo.
    triggers: ["start a monorepo task to <prompt>"]
    projects: [monorepo]
    params: { prompt: What to build }
    tool: orca_start_task
    args: { prompt: "{prompt}" }
```

The tool's `project` arg is preset to `monorepo` and `{project}` is filled with it. With `projects: [monorepo, site]` the assistant picks one of the two from what you say, and any other value is refused. In the desktop app, toggle projects in the command editor, or open a project under Projects to add existing commands or start a new one. Renaming a project there renames it in its commands too.

A command keeps its tool's approval rule, so one built on an approval-gated tool still needs your yes. [Voice commands](voice-commands.md) has every rule.

### Command recipes

[config.example.yaml](../config.example.yaml) has these commands. Copy the ones you want into your config. Each one returns instructions for the assistant to follow using the tools available in the conversation.

| Say | What the assistant does |
|---|---|
| "brief me" | Gives a spoken briefing across your projects, most urgent first: tasks waiting on you, red CI on main, PRs to review, what's still running. |
| "catch me up on my-app" | Summarizes what changed in the last few days, what's in flight and what's blocked, in five sentences or fewer. |
| "build dark mode in my-app" | Starts an agent that writes a spec, opens a draft PR and builds it. When the pieces are large and independent, the agent stops after the spec and the assistant asks whether to build them in parallel. Say "with codex" to pick the agent. |
| "wrap up" | Reads one sentence per finished or idle task with its PR link, then asks which sessions to stop. |
| “Let’s start a brainstorming session.” | Asks one question at a time and saves [Markdown notes](voice-commands.md#brainstorming-session) in a connected local folder with write access. |

"brief me" and "catch me up" need `gh` logged in. `claude_ask` runs Claude Code in plan mode, which can run `gh` and `git` but edits nothing.

## Example settings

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

A requested agent takes precedence over the project's agent, the global agent, and Orca's default. The installer adds a `$schema` line pointing at [config.schema.json](../config.schema.json), so editors with the YAML language server autocomplete keys and flag type errors.
