// bun run cover generates both README themes without network access.
import { readFileSync, writeFileSync } from "node:fs";

const asset = name => readFileSync(new URL(`marks/${name}`, import.meta.url), "utf8").trim();
const licenses = ["orca", "lobe-icons"].map(name => asset(`LICENSE-${name}.txt`)).join("\n\n");
const symbols = ["claude-color", "codex-color", "orca", "mcp"].map(name => {
  const svg = asset(name + ".svg");
  const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
  const paths = svg.match(/<svg\s[^>]*>([\s\S]+)<\/svg>/)[1].replace(/<title>.*?<\/title>/, "");
  return `<symbol id="${name}" viewBox="${viewBox}" fill="currentColor" fill-rule="evenodd">${paths}</symbol>`;
}).join("\n");

const desc = "A voice assistant calls Earpiece through an MCP host. Earpiece connects to Orca, Claude Code, Codex and other tools through adapters.";
const sans = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

function render(ink, paper, muted, line) {
  const parts = [];
  const draw = s => parts.push(s);
  const text = (x, y, label, size, weight, color, align = "middle") =>
    draw(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${align}">${label}</text>`);
  const stroke = (d, color, width = 2) =>
    draw(`<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
  const tile = (cx, cy, size, r, color) =>
    draw(`<rect x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" rx="${r}" fill="${color}"/>`);
  const logo = (id, cx, cy, size) =>
    draw(`<use xlink:href="#${id}" x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" color="${ink}"/>`);
  const stage = (x, label, sub) => {
    text(x, 214, label, 23, 650, ink);
    text(x, 241, sub, 18, 400, muted);
  };

  // The same path carries tool calls and results.
  draw('<g transform="translate(0 16)">');
  for (const [start, end] of [[172, 277], [377, 480]]) {
    stroke(`M${start} 136H${end}m-7 -6 7 6-7 6M${start + 7} 130l-7 6 7 6`, line);
  }
  stroke("M608 136H665", line);

  [10, 26, 44, 22, 64, 38, 14, 30, 10].forEach((height, i) =>
    stroke(`M${73 + 9 * i} ${136 - height / 2}v${height}`, ink, 5.5));
  stage(109, "Voice assistant", "Phone or computer");

  logo("mcp", 327, 136, 60);
  stage(327, "MCP host", "Claude Desktop");

  tile(544, 136, 98, 25, ink);
  draw(`<g transform="translate(544 136)" fill="${paper}">`);
  for (const dir of [-1, 1]) {
    draw(`<g transform="scale(${dir} 1) rotate(-14)">
      <path d="M-10-26c-11 0-18 6-18 17 0 7 3 11 8 14v18a5 5 0 0 0 10 0V6c5 0 8-4 8-10v-14c0-5-3-8-8-8Z"/>
      <rect x="-10" y="-20" width="5" height="16" rx="2.5" fill="${ink}"/>
    </g>`);
  }
  draw("</g>");
  stage(544, "Earpiece", "Local MCP server");

  draw("</g>");
  stroke("M710 42H689Q665 42 665 66V270Q665 294 689 294H710", line);
  stroke("M665 126H710M665 210H710", line);
  const adapters = [
    ["Orca", "Start a task in a worktree"],
    ["Claude Code", "Ask about a codebase"],
    ["Codex", "Check on a running task"],
    ["Other adapters", "tmux, Freefall or your own"],
  ];
  adapters.forEach(([name, detail], i) => {
    const y = 42 + i * 84;
    text(797, y - 1, name, 21, 630, ink, "start");
    text(797, y + 24, detail, 17.5, 400, muted, "start");
  });
  tile(753, 42, 44, 12, "#0874de");
  logo("orca", 753, 42, 35);
  logo("claude-color", 753, 126, 42);
  logo("codex-color", 753, 210, 46);
  stroke("M740 294h26M753 281v26", ink, 3);

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="336" viewBox="0 0 1080 336" role="img" aria-labelledby="title desc" font-family="${sans}">
<title id="title">How Earpiece connects to your tools</title>
<desc id="desc">${desc}</desc>
<!-- Icon licenses
${licenses}
-->
<defs>
${symbols}
</defs>
${parts.join("\n")}
</svg>\n`;
}

const themes = {
  light: ["#111111", "#ffffff", "#555555", "#888888"],
  dark: ["#ffffff", "#111111", "#bcbcbc", "#888888"],
};
for (const [theme, palette] of Object.entries(themes)) {
  writeFileSync(new URL(`cover-${theme}.svg`, import.meta.url), render(...palette));
}
