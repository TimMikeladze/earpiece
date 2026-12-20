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

const desc = "Three voice requests through Earpiece. Get a changelog preview on Vercel, check whether the CLI and Mac app can ship, then publish the CLI and have Codex fix the Mac crash.";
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
  const rows = [
    {
      prompt: ["“Turn this week’s PRs into a", "changelog. Put it on Vercel.”"],
      tool: "Orca",
      result: "Changelog live on Vercel.",
      wave: [8, 18, 35, 22, 12, 29, 16, 7],
    },
    {
      prompt: ["“Can we ship the Mac app", "and the CLI today?”"],
      tool: "Claude Code",
      result: "CLI ready. Mac app crashes.",
      wave: [9, 26, 18, 10, 36, 23, 16, 8],
    },
    {
      prompt: ["“Ship the CLI. Have Codex", "fix the crash.”"],
      tool: "Codex",
      result: "CLI shipped. Fix in review.",
      wave: [7, 16, 29, 17, 37, 12, 23, 9],
    },
  ];

  // Route each request through the same local server.
  for (const y of [65, 329]) {
    stroke(`M419 ${y}C505 ${y} 469 197 538 197`, line);
    stroke(`M662 197C731 197 695 ${y} 781 ${y}`, line);
  }
  stroke("M419 197H538M662 197H781", line);
  rows.forEach(({prompt, tool, result, wave}, i) => {
    const y = 65 + i * 132;
    wave.forEach((h, j) => stroke(`M${16 + 6 * j} ${y - h / 2}v${h}`, ink, 4));
    text(80, y - 6, prompt[0], 24, 520, ink, "start");
    text(80, y + 26, prompt[1], 24, 520, ink, "start");
    stroke(`M773 ${y - 7}l8 7-8 7`, line, 2.5);
    text(867, y - 6, tool, 24, 650, ink, "start");
    text(867, y + 25, result, 20, 400, muted, "start");
  });

  tile(600, 197, 96, 24, ink);
  draw('<g transform="translate(600 197)">');
  for (const dir of [-1, 1]) {
    draw(`<g transform="scale(${dir} 1) rotate(-14)" fill="${paper}">
      <path d="M-10-26c-11 0-18 6-18 17 0 7 3 11 8 14v18a5 5 0 0 0 10 0V6c5 0 8-4 8-10v-14c0-5-3-8-8-8Z"/>
      <rect x="-10" y="-20" width="5" height="16" rx="2.5" fill="${ink}"/>
    </g>`);
  }
  draw("</g>");
  text(600, 282, "Earpiece", 27, 680, ink);
  logo("mcp", 523, 311, 22);
  text(539, 318, "Local MCP server", 18, 450, muted, "start");

  tile(824, 65, 48, 13, "#0874de");
  logo("orca", 824, 65, 38);
  logo("claude-color", 824, 197, 47);
  logo("codex-color", 824, 329, 51);

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="394" viewBox="0 0 1200 394" role="img" aria-labelledby="title desc" font-family="${sans}">
<title id="title">A release call with Earpiece</title>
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
