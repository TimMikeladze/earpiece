# Using Freefall from Earpiece

Earpiece calls `freefall mcp`. The CLI can preview actions on its own. Live control also needs the Freefall app running. Setup leaves Freefall off by default, even with `--yes`.

## Install on an Apple silicon Mac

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

## Run from source

From an Earpiece checkout, point setup at the directory containing the Freefall executable.

```bash
PATH="$HOME/freefall/.venv/bin:$PATH" bun run setup --freefall --no-install
```

Quit and reopen the MCP host. Ask "List my Freefall tasks" to test the connection without taking a screenshot. Setup checks the [Freefall MCP interface](https://github.com/walidboulanouar/freefall#use-it-from-other-agents-mcp) and saves the CLI path. To configure by hand, put these settings in `~/.earpiece/config.yaml` and adjust the path.

```yaml
freefall: true
binaries:
  freefall: ~/freefall/.venv/bin/freefall
```

## Screen access

Freefall can keep capturing frames while its session is open. A dry run prevents input, but it can still capture the screen and use a hosted model. `freefall_observe` sends the JPEG to your assistant. `freefall_decide` uses Freefall's configured decision backend. The local heuristic cannot interpret images. Use a vision-capable backend for screen decisions. Earpiece stores the prompt, task identifiers, mode and labels in the task registry. It does not save screenshots.

To disable access through Earpiece, remove any commands targeting Freefall, set `freefall: false` and restart the host. A separate Freefall registration remains independent.

## Voice commands

```yaml
commands:
  preview-scroll:
    description: Preview a scroll without moving the page.
    triggers: ["preview scrolling"]
    tool: freefall_start_task
    args:
      prompt: scroll down
      mode: dry-run
      name: scroll preview
```

| Tool | Behavior |
|---|---|
| `freefall_observe` | Returns screen metadata and a JPEG to the assistant. |
| `freefall_decide` | Pass `question` for a yes/no decision, add `options` for a choice, or set `levels` from 2 to 10 for a score. |
| `freefall_start_task` | Pass `prompt` and optionally `mode`, `name` and `project`. Requires approval. The default project label is `desktop`. |
| `freefall_status` | Pass the numeric Freefall `id` for one task or omit it for all tasks in the connected session. |
| `freefall_stop` | Requires approval. Cancels the current task and pending commands, including work started outside Earpiece. |

Starts default to `dry-run`. The connected app can support `guide` for explanations, `background` for input in the target app and `drive` for direct control with app consent. Freefall may change the session mode when a task starts. Without the app, only dry-run is available.

## Check in

`tasks` lists work started through Earpiece. `check_in` accepts the Earpiece ID, project, name or `freefall:<task_id>` and returns recent notes. A task with outcome `needs_input` appears as `waiting on you`, even when its Freefall state is `done`. A completed dry run means the preview finished.

If Freefall loses a session, Earpiece keeps the record as `unavailable`. Verify what happened before trying again. Standalone Freefall can reuse a numeric ID after a restart. Only the latest matching record can report a live status.

## Implementation

Earpiece is the only registration needed in the voice assistant. With `freefall: true`, it starts `freefall mcp` on demand and shares the stdio session across calls. A separate registration would expose the same actions twice and let calls bypass Earpiece's approval and task recording. Setup preserves existing registrations.

- [x] Define the integration and check the upstream [MCP tools](https://github.com/walidboulanouar/freefall/blob/v0.3.0/src/freefall/mcp/__init__.py).
- [x] Add a reusable stdio tool client and pass text and images through adapter actions and voice commands.
- [x] Expose observation, screen decisions, start, status and stop. Record Earpiece starts, resolve live outcomes for `tasks` and `check_in`, and retain unavailable entries without replaying actions.
- [x] Detect the CLI in setup, document the opt-in and teach the assistant when to use it.
- [x] Verify setup, protocol, approvals, task state and shutdown against isolated fixtures. Run the project checks.

Prefer dedicated tools for coding and CLI work. Use Freefall for questions about the screen and GUI tasks. Keep the user's configured models, default starts to dry-run, and require approval for starts and the session-wide stop. Never forward arbitrary desktop commands. The app handles live input permissions. A voice frontend inside Freefall would require upstream changes and is outside this adapter.
