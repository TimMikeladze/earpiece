// bun run cover generates both README themes without network access.
import { readFileSync, writeFileSync } from "node:fs";

const asset = name => readFileSync(new URL(`marks/${name}`, import.meta.url), "utf8").trim();
const licenses = ["orca", "lobe-icons"].map(name => asset(`LICENSE-${name}.txt`)).join("\n\n");
const marks = ["claude-color", "codex-color", "orca", "mcp"];
const symbols = marks.map(name => {
  const source = asset(name + ".svg");
  const svg = name === "orca" ? source.replace("fill:#ffffff", "fill:currentColor") : source;
  const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
  const paths = svg.match(/<svg\s[^>]*>([\s\S]+)<\/svg>/)[1].replace(/<title>.*?<\/title>/, "");
  return `<symbol id="${name}" viewBox="${viewBox}" fill="currentColor" fill-rule="evenodd">${paths}</symbol>`;
}).join("\n");

const desc = "Claude connects your phone to Claude Desktop over the internet. Desktop calls Earpiece locally over MCP. Earpiece starts agents through tmux or Orca.";

function render(ink, muted, line, panel) {
  const label = (x, y, text, size = 18, color = ink, weight = 600) =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${color}">${text}</text>`;
  const logo = (name, x, y, size) =>
    `<use xlink:href="#${name}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" color="${ink}"/>`;
  const link = (x, width, caption) => `
    <path d="M${x} 100h${width}m-6 -6 6 6-6 6M${x + 6} 94l-6 6 6 6" stroke="${muted}" fill="none" stroke-width="2"/>
    ${label(x + width / 2, 84, caption, 16, muted, 400)}`;
  const wave = [6, 16, 30, 10, 22, 12, 4].map((h, i) =>
    `<path d="M${64 + i * 5} ${100 - h / 2}v${h}" stroke="${ink}" stroke-width="3"/>`).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 900 208" font-family="Helvetica, Arial, sans-serif" text-anchor="middle" stroke-linecap="round" stroke-linejoin="round" role="img" aria-labelledby="title desc">
<title id="title">Starting a coding task from your phone</title>
<desc id="desc">${desc}</desc>
<!-- Icon licenses
${licenses}
-->
<defs>${symbols}</defs>
<rect x="231" y="5" width="665" height="198" rx="22" fill="${panel}" stroke="${line}"/>
${label(324, 33, "Your computer", 16, muted)}
<rect x="56" y="60" width="46" height="80" rx="10" stroke="${ink}" stroke-width="3" fill="none"/>
<path d="M74 67h10M73 133h12" stroke="${ink}" stroke-width="3"/>
${wave}
${label(79, 170, "Voice mode")}
${link(128, 142, "Internet")}
${logo("claude-color", 324, 100, 62)}
${label(324, 170, "Claude Desktop")}
${link(379, 106, "MCP")}
${logo("mcp", 540, 100, 58)}
${label(540, 170, "Earpiece")}
<path d="M593 100h33q12 0 12-12V64q0-12 12-12h32m-6-6 6 6-6 6M626 100q12 0 12 12v24q0 12 12 12h32m-6-6 6 6-6 6" fill="none" stroke="${muted}" stroke-width="2"/>
${logo("codex-color", 733, 52, 34)}
${logo("claude-color", 779, 52, 34)}
${label(756, 95, "Agents in tmux")}
<rect x="737" y="129" width="38" height="38" rx="9" stroke="${ink}" stroke-width="2" fill="none"/>
${logo("orca", 756, 148, 30)}
${label(756, 190, "Orca")}
</svg>\n`;
}

const themes = {
  light: ["#161b22", "#526170", "#d0d7de", "#f6f8fa"],
  dark: ["#f0f6fc", "#adbaca", "#39424d", "#161b22"],
};
for (const [theme, palette] of Object.entries(themes)) {
  writeFileSync(new URL(`cover-${theme}.svg`, import.meta.url), render(...palette));
}
