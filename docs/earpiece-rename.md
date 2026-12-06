# Rename to Earpiece

The project was agentic-voice-relay (and agent-bridge before that). It's now Earpiece.

## What changes

- Package, bin, MCP server name, Claude Desktop entry and skill: `earpiece`.
- Home directory: `~/.earpiece` (config, task registry, copied app). `EARPIECE_HOME` moves it.
- Environment variables: `AGENTIC_VOICE_RELAY_*` become `EARPIECE_*` (`EARPIECE_CONFIG`, `EARPIECE_HOME`, `EARPIECE_DEFAULT_AGENT`, `EARPIECE_PROJECTS_ROOT`, `EARPIECE_ADAPTERS`, `EARPIECE_MAX_OUTPUT`).
- Display name in setup output, docs and the README cover: Earpiece. Prose that called the product "the relay" or "the bridge" says Earpiece.
- GitHub repo: `TimMikeladze/earpiece`. GitHub redirects the old `agentic-voice-relay` URL. The install commands in the docs use the new path.

Internal identifiers (`bridgeHome`, `BridgeConfig`, the `bridge_adapters` tool) keep their names. Renaming the tool would break voice commands that call it with `tool: bridge_adapters`.

## Migration

Setup already migrates agent-bridge installs. It now treats agentic-voice-relay the same way:

- Replaces an `agentic-voice-relay` or `agent-bridge` entry in `claude_desktop_config.json` with `earpiece`, keeping its env apart from the old config variable.
- A registration whose `AGENTIC_VOICE_RELAY_CONFIG` or `AGENT_BRIDGE_CONFIG` points at an old default path moves to `~/.earpiece/config.yaml`. A custom path is kept.
- Copies `~/.agentic-voice-relay/config.yaml` and `tasks.yaml` into `~/.earpiece` when the new files don't exist. The old directory, including its copied app, stays in place.
- Removes `agentic-voice-relay`, `agent-bridge` and `agent-bridge-config` skill links from `~/.claude/skills`.
