# README cover

`assets/cover-light.svg` and `assets/cover-dark.svg` are the README cover. `assets/cover.mjs` writes both from one layout; only the palette differs.

```bash
node assets/cover.mjs
```

The README shows them through `<picture>` with a `prefers-color-scheme: dark` source, which GitHub switches with its own theme. A media query inside one SVG would follow the OS theme instead.

## What it shows

- You talk to Claude on a phone or the Mac. Claude picks a tool from the tool descriptions and the relay's `initialize` instructions.
- Claude Desktop has to be open on the Mac. It starts the relay from `claude_desktop_config.json` and runs its tool calls. The phone-to-Desktop hop comes from how Claude works, not from code in this repo.
- The relay (`server.ts`) speaks newline-delimited JSON-RPC over stdio: `initialize`, `tools/list`, `tools/call`. Tools are `tasks`, `check_in`, `bridge_adapters`, `<adapter>_<action>` and configured commands. Tools with `needsApproval` refuse to run without `confirmed: true`.
- Adapters call `orca`, `tmux`, `claude -p` and `codex exec` through `execFile`. The relay itself has no file tools: it reads `config.yaml` at start and writes `tasks.yaml`. Agents edit code in their worktrees.

## Editing

Change counts and tool names in `assets/cover.mjs` when adapters change (`orca_* 17 tools` comes from `tools/list`). Text is placed by hand, so check both renders after an edit. System font stacks only, no web fonts or `foreignObject`, so GitHub's image proxy renders them.
