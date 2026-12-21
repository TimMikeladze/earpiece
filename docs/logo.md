# Earpiece logo

![Earpiece](../assets/logo/earpiece.svg)

Use [earpiece.svg](../assets/logo/earpiece.svg) for the animated logo with the name and [mark.svg](../assets/logo/mark.svg) for the still earbud. Sound waves leave the speaker every two seconds and the earbud bobs twice per loop. Browsers with reduced motion enabled show the first frame.

The wordmark follows the viewer's color scheme: dark ink on a light system theme, light ink on a dark one. GitHub renders the SVG as an image, so it follows the operating system setting rather than GitHub's theme.

## Change the artwork

The earbud grid, palette, wave timing and pixel lettering are in [bake.ts](../assets/logo/bake.ts).

```sh
bun run logo            # Rewrite earpiece.svg and mark.svg
bun run logo --print    # Also print every fifth frame as text
```

Commit the generated SVGs with the script. The README loads them directly.
