---
name: earpiece
description: Set up, configure and troubleshoot Earpiece, the local MCP server that lets a voice assistant (Claude through Claude Desktop by default) drive coding agents and CLI apps on the user's computer, with built-in adapters for Orca, Claude Code, Codex, tmux and optional Freefall. Use when installing or updating Earpiece, adding or changing a voice command, trigger phrase or Earpiece's custom instructions, changing a project's default agent, launcher or worktree path, or when Earpiece's tools are missing from Claude Desktop.
---

# Earpiece

Earpiece runs anywhere with Node.js 18+ and an MCP host that runs local servers. Setup runs on macOS and Linux and registers Claude Desktop. On Windows, register `dist/server.js` with the MCP host by hand. An MCP host starts it; nothing else needs to stay running.

The CLI is `npx earpiece <command>` with `setup` (default), `check [path]`, `serve`, `app` and `uninstall`. Once installed, `node <install>/dist/cli.js` is the same CLI without a download. The install is the directory named by the `# yaml-language-server: $schema=` line at the top of the config, minus `config.schema.json`: `~/.earpiece/app`, or a git checkout for a development install.

The config is `~/.earpiece/config.yaml` (or `$EARPIECE_HOME/config.yaml`). An `EARPIECE_CONFIG` in the `earpiece` entry of Claude Desktop's `claude_desktop_config.json` overrides that path. That file is in `~/Library/Application Support/Claude/` on macOS and `~/.config/Claude/` on Linux.

## Set up or update

Your shell has no TTY, so setup asks nothing; the user answers through you.

1. Run `npx earpiece setup --no-install`. It copies Earpiece, writes the config, registers it with Claude Desktop (after a backup), links this skill for Claude Code, and checks that Earpiece starts. Done when the output ends with `Done.` after `ok  Earpiece starts`.
2. For each tool the output lists as `missing` with an install command, ask the user whether to install it, quoting the command. Run the ones they approve, then run step 1 again.
3. Ask which agent Orca should start by default and where their projects live if the config has no `defaultAgent` or `projectsRoot`. Apply the answers with the config steps below.
4. Tell the user to quit and reopen Claude Desktop, then say "What's running?". If they ask you to restart it on macOS: `osascript -e 'quit app "Claude"'`, wait for it to exit, `open -a Claude`. Elsewhere, ask them to restart it.

## Uninstall

Run `npx earpiece uninstall`. Without a TTY it only prints what it would remove. Show the user that list, ask whether to delete their settings too, then run it with `--yes`, adding `--purge` only if they said yes to deleting settings.

## Enable Freefall

Only when the user asks for Freefall screen access, run `npx earpiece setup --no-install --freefall` with the Freefall CLI on PATH. Setup checks the MCP tool list and stores the path. If needed, set `binaries.freefall` to the absolute CLI path first. No extra Claude Desktop registration is needed. Restart the host and test with `freefall_status` without an ID. Screen questions may share images with the assistant or Freefall model. Starts default to dry-run and require approval of the prompt and mode. Stop needs approval and affects the current Freefall session.

## Edit the config

1. Read the config, `<install>/config.schema.json` and [config.md](config.md). The schema is the source of truth for keys and types.
2. Turn the request into YAML, keeping the user's words for trigger phrases and prompts. For a command that runs a tool, read that tool's `params` and `required` in `<install>/dist/adapters/<adapter>.js` (`orca_start_task` is action `start_task` in `orca.js`; `tasks` and `check_in` are in `dist/server.js`).
3. Edit the file in place, keeping comments and the schema line. Change only the keys the request names.
4. Run `node <install>/dist/cli.js check`. Done when it prints `Config OK` and lists any new command under `Commands`. On failure, fix the field it names and run it again.
5. Tell the user to restart Claude Desktop and give one phrase to try.

## Tools missing in Claude Desktop

Work down this list and stop at the first failure:

- `node <install>/dist/cli.js check` passes.
- The `earpiece` entry in `claude_desktop_config.json` has a `command` that exists and an `args` path to `<install>/dist/server.js`. Running setup again repairs a moved install or a changed Node path.
- `~/Library/Logs/Claude/mcp-server-earpiece.log` shows why the last start failed.
- Claude Desktop was restarted after the last change.
