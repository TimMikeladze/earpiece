# Write an adapter

1. Copy [adapters/_template.ts](../adapters/_template.ts) to `adapters/<app>.ts` and update its name and CLI. Files whose names start with an underscore are helpers. The build compiles adapters to `dist/adapters`.
2. Set `bin` to the executable name. `binEnv` optionally names a legacy environment override. In your YAML config, `binaries` maps executable names to commands or paths.
3. Define each action's description, `params`, and `required` arguments. Export the adapter using `satisfies Adapter`. The server publishes each action as `<app>_<action>` and checks required fields and argument types before dispatch.
4. Run `bun run test`. Use a fake executable to assert argument boundaries, target selection, and errors without changing a live app.

Use `args(args)` for a single CLI invocation. Return one string per argument. Use `cwd(args)` when the command needs a working directory and `format(stdout, args)` to make the output easier to use.

Use `run(ctx, args)` for multi-step actions. `ctx.exec(bin, argv, options)` returns a typed command result. `ctx.which(bin)` resolves an executable. Resolve user-provided selectors before running a command that can act on an implicit target. Set `readOnly: true` for queries and `needsApproval: true` for destructive actions.

[adapters/_lib.ts](../adapters/_lib.ts) provides tmux-backed actions through `terminalAgentActions()`. If a start action produces an Orca, tmux or Freefall identity, [`trackTask()`](../task-recording.ts) accepts a typed `TaskInput` and records it after the invocation succeeds. See [the task schema](../state.ts) for the supported session transports.

Set `adaptersDir` to load compiled adapters from a separate location. The server discovers default exports from `.js` and `.mjs` modules there. An adapter written outside this project can depend on the same contract and compile its own TypeScript against Node.

## Call another local MCP server

Use `ctx.mcp(bin, argv, tool, arguments, timeoutMs)` in an action. The executable follows the same `binaries` lookup as `ctx.exec`. Keep the executable, arguments to start the server and tool name fixed in the adapter. Expose only the input fields needed for that action. Set `enabled: false` on the adapter to skip registration.

```ts
async run(ctx) {
  return ctx.mcp("freefall", ["mcp"], "freefall_observe");
}
```

Returning the result directly passes text and image blocks to the assistant. To use structured data, read `result.structuredContent` in the adapter and format the fields you need. `maxOutput` clips text. Images stay intact. A command's `prompt` follows the image as a text block.

Calls sharing an executable and argument list use one stdio session. The client waits up to 10 seconds for initialization and 60 seconds per call by default. A tool error rejects the call. A disconnect or timeout fails pending calls and the next request opens a new session. The client never retries automatically. See [the Freefall adapter](../adapters/freefall.ts).
