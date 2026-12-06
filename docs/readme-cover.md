# README cover

`assets/cover-light.svg` and `assets/cover-dark.svg` are the README cover. `assets/cover.mjs` writes both from one layout; only the palette differs.

```bash
node assets/cover.mjs
```

The README shows them through `<picture>` with a `prefers-color-scheme: dark` source, which GitHub switches with its own theme. A media query inside one SVG would follow the OS theme instead.

## What it shows

- You, drawn as a person with a spoken request ("Put three agents on the login bug.") and the spoken reply. Your voice goes into the assistant app on a phone or computer, which sends the audio to the assistant. It picks a tool from the tool descriptions and Earpiece's `initialize` instructions.
- An MCP host has to be open on the computer running Earpiece, macOS, Linux or anything with Node.js 18+. It starts Earpiece and runs its tool calls. The cover shows Claude Desktop, which setup registers in `claude_desktop_config.json`. The phone-to-Desktop hop comes from how Claude works, not from code in this repo.
- Earpiece (`server.ts`) speaks newline-delimited JSON-RPC over stdio: `initialize`, `tools/list`, `tools/call`. Tools are `tasks`, `check_in`, `bridge_adapters`, `<adapter>_<action>` and configured commands. Tools with `needsApproval` refuse to run without `confirmed: true`.
- The built-in adapters call `orca`, `tmux`, `claude -p` and `codex exec` through `execFile`. The cover labels them as built-in; added adapters run the same way. Earpiece itself has no file tools: it reads `config.yaml` at start and writes `tasks.yaml`. Agents edit code in their worktrees.

## Editing

Change counts and tool names in `assets/cover.mjs` when adapters change (`orca_* 17 tools` comes from `tools/list`). Text is placed by hand, so check both renders after an edit. System font stacks only, no web fonts or `foreignObject`, so GitHub's image proxy renders them.
