# README cover

The README uses `assets/cover-light.svg` and `assets/cover-dark.svg` in a `<picture>` element. GitHub picks the matching theme. Edit the single layout in [cover.mjs](../assets/cover.mjs) and regenerate both files.

```bash
bun run cover
```

## What the drawing needs to show

- Follow one spoken screen question from the assistant on a phone or computer through the local MCP host to Earpiece. The host starts Earpiece over stdio. Claude Desktop is the example host.
- Separate the CLI adapters from the optional Freefall connection. Show the JPEG returning through the host to the assistant, which speaks the answer.
- Distinguish reading a screen from running a desktop task. Show the approval rule and dry-run default for task starts.
- Keep configuration and shared task tracking local. Images pass through to the assistant and stay out of the task registry.

Update the README's setup instructions, examples and image alternative text with the same flow. Keep labels readable at GitHub widths, use system fonts and check both SVG renders after editing. Verify links, example config, tool names and reproducible generation before committing.
