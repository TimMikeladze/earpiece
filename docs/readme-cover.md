# README cover

The README uses `assets/cover-light.svg` and `assets/cover-dark.svg` in a `<picture>` element. GitHub picks the matching theme. Edit the single layout in [cover.mjs](../assets/cover.mjs) and regenerate both files.

```bash
bun run cover
```

## What the drawing shows

- Follow a spoken check-in on a coding task. The assistant chooses `check_in`, Claude Desktop relays the call over stdio and Earpiece looks up the session. The assistant reads back a summary of the latest output.
- Give Earpiece the most visual emphasis. Group the adapters together, including optional Freefall and the option to write your own.
- Show where settings, voice commands and task records live on the computer. Keep provider-specific setup and approvals in the README.

Keep the README alternative text and SVG descriptions in sync with the example. Use system fonts, check both themes at GitHub widths and verify that regenerating the files produces the same output.
