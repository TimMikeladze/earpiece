# README cover

Run `bun run cover` after editing [cover.mjs](../assets/cover.mjs). It writes [the light cover](../assets/cover-light.svg) and [the dark cover](../assets/cover-dark.svg) without network access. Each SVG embeds the illustration and product marks. Keep the README alternative text and expandable transcript in sync with the dialogue.

The example starts with a voice request on a walk. Claude Desktop passes the call to Earpiece. In an existing Orca starter repo, `orca_start_task` creates a worktree and starts Codex. The agent uses the Vercel CLI to create a preview. The next turn uses `tasks` and `check_in` to read project updates. The last turn uses `orca_send` to answer the Docs agent and `check_in` to get the preview status.

## Artwork

[The walking illustration](../assets/cover/walk.jpg) was created with the built-in image generator. The [original prompt](#illustration-prompt) is below. The voice waveform is drawn in the generator. All text and logos are separate SVG elements.

The Orca mark comes from [Orca’s resources](https://github.com/stablyai/orca/blob/main/resources/logo.svg) under [its MIT license](../assets/cover/LICENSE-orca.txt). The [Claude](https://lobehub.com/icons/claude), [Codex](https://lobehub.com/icons/codex), [GitHub](https://lobehub.com/icons/github) and [Vercel](https://lobehub.com/icons/vercel) icons come from [Lobe Icons](https://github.com/lobehub/lobe-icons/tree/master/packages/static-svg/icons) under [its MIT license](../assets/cover/LICENSE-lobe-icons.txt).

## Illustration prompt

<details>
<summary>Show the prompt used for the walking scene</summary>

Create a vivid portrait-format 2:3 editorial illustration, art only, full bleed, no text anywhere, no speech bubbles or overlaid graphics. This is the left-hand opening scene of a designer developer's illustrated voice assistant field guide. The human is unmistakably the entire focus. A single stylish adult man of about 30, warm medium brown skin, thick short curly black hair with a few windswept curls, trimmed close beard, a striking white Apple AirPods Pro earbud with little white stem precisely IN the clearly visible ear (the earbud is an important focal point), walking toward the RIGHT, face in crisp right-facing side profile, smiling and mouth slightly open in the act of speaking, bright cobalt blue lightweight hooded windbreaker unzipped over a plain white tee, tangerine orange small backpack, dark navy trousers, casually swinging arms in mid-stride, hands empty, no phone and no screens. Dynamic bold figure seen close, framed from mid-thigh to above head. Head fully visible with clear sky above, ear near upper third. Behind him is a spectacular sunny San Francisco bayside trail: twisting ochre footpath, the warm vermilion Golden Gate Bridge small in the middle distance to the right of him, blue green bay sparkling, distant violet layered headlands, vivid yellow wildflowers and sculptural dark green coastal cypresses, sky turquoise with a small number of peach and ivory clouds, pale yellow sun. Bright early evening rim light, summery air, clear visual separation between silhouette and background. Premium hand-drawn travel poster meets contemporary graphic novel, expressive confident deep inky navy outlines, clean cut-paper shadow shapes, restrained subtle screenprint grain, well designed large graphic shapes, professional spot color print quality, rich saturated contrasting palette, energetic yet calm. No gradients, no text, no lettering, no captions, no panels, no UI, no border, no logos, no watermarks, no additional people, no bulky headphones, no wires.

</details>
