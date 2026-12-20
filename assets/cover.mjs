// bun run cover generates both README themes without network access.
import { readFileSync, writeFileSync } from "node:fs";

const asset = name => readFileSync(new URL(`marks/${name}`, import.meta.url), "utf8").trim();
const licenses = ["orca", "lobe-icons"].map(name => asset(`LICENSE-${name}.txt`)).join("\n\n");
const marks = ["claude-color", "codex-color", "orca", "mcp", "slack-icon", "google-gmail", "google-calendar", "vercel-icon"];
const symbols = marks.map(name => {
  const source = asset(name + ".svg");
  const svg = name === "orca" ? source.replace("fill:#ffffff", "fill:currentColor") : source;
  const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
  const paths = svg.match(/<svg\s[^>]*>([\s\S]+)<\/svg>/)[1].replace(/<title>.*?<\/title>/, "");
  return `<symbol id="${name}" viewBox="${viewBox}" fill="currentColor" fill-rule="evenodd">${paths}</symbol>`;
}).join("\n");

const desc = "Your phone and computer can be on different networks. Claude links your devices over the internet. Keep Claude Desktop open with Earpiece connected locally via MCP. Ask for a meeting briefing, save brainstorming notes as Markdown, or start a pickup basketball app in Orca and deploy it to Vercel. Earpiece also connects to desktop apps via Freefall and your own tools.";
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
  const orca = (cx, cy, size) => {
    draw(`<rect x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" rx="${size / 4}" fill="none" stroke="${ink}" stroke-width="${size * 0.06}"/>`);
    logo("orca", cx, cy, size * 0.8);
  };
  const arrow = (x, y) => stroke(`M${x - 8} ${y - 7}l8 7-8 7`, line, 2.5);

  // Show what travels with you and what stays running on the computer.
  stroke("M23 19h22q6 0 6 6v42q0 6-6 6H23q-6 0-6-6V25q0-6 6-6ZM29 26h10M30 66h8", ink, 3.5);
  text(76, 42, "Talk from anywhere", 32, 680, ink, "start");
  text(76, 75, "No shared network needed.", 23, 400, muted, "start");
  draw(`<path d="M430 46H455M514 46H539" stroke="${line}" stroke-dasharray="1 9" stroke-width="3" stroke-linecap="round"/>`);
  stroke("M465 46a19 19 0 1 0 38 0a19 19 0 1 0-38 0M465 46h38M484 27c-11 10-11 28 0 38 11-10 11-28 0-38Z", muted, 2.4);
  draw('<g transform="translate(50 0)">');
  stroke("M530 57V32q0-5 5-5h44q5 0 5 5v25M522 58h70l-5 7h-60Z", ink, 3.5);
  text(616, 42, "Claude links your devices over the internet", 30, 650, ink, "start");
  text(616, 75, "Keep Claude Desktop open with Earpiece connected via MCP.", 23, 400, muted, "start");
  draw("</g>");
  stroke("M14 96H1436", line, 1);
  draw('<g transform="translate(0 112)">');

  // Examples of requests made through the voice assistant.
  const requests = [
    {
      y: 51, wave: [8, 18, 35, 22, 12, 29, 16, 7],
      lines: ["“Catch me up before", "my next meeting.”"],
    },
    {
      y: 166, wave: [9, 26, 18, 10, 36, 23, 16, 8],
      lines: ["“Let’s start a", "brainstorming session.”"],
    },
    {
      y: 376, wave: [7, 16, 29, 17, 37, 12, 23, 9],
      lines: [
        "“Let’s build a pickup", "basketball app. Start a",
        { prefix: "new project in", width: 161, mark: "orca", suffix: "Orca." },
        { prefix: "Deploy it to", width: 134, mark: "vercel-icon", suffix: "Vercel.”" },
      ],
    },
  ];
  requests.forEach(({ y, wave, lines }) => {
    wave.forEach((h, j) => stroke(`M${14 + 6 * j} ${y - h / 2}v${h}`, ink, 4));
    lines.forEach((words, i) => {
      const baseline = y + 11 + (i - (lines.length - 1) / 2) * 34;
      if (typeof words === "string") return text(77, baseline, words, 26, 520, ink, "start");

      // Keep the space before each inline mark stable across fallback fonts.
      const { prefix, width, mark, suffix } = words;
      const cx = 77 + width + 21;
      draw(`<text x="77" y="${baseline}" font-size="26" font-weight="520" fill="${ink}" textLength="${width}" lengthAdjust="spacingAndGlyphs">${prefix}</text>`);
      if (mark === "orca") orca(cx, baseline - 10, 26);
      else logo(mark, cx, baseline - 10, 25);
      text(cx + 20, baseline, suffix, 26, 520, ink, "start");
    });
    stroke(`M387 ${y}C455 ${y} 426 199 481 199`, line, 2.3);
  });

  // The note describes the configured action, outside the spoken quote.
  stroke("M79 217h16l8 8v23H79ZM95 217v9h8M85 232h12M85 238h8", muted, 2);
  text(115, 228, "Preset command saves", 21, 450, muted, "start");
  text(115, 254, "Markdown notes locally.", 21, 450, muted, "start");

  draw('<g transform="translate(50 0)">');
  arrow(431, 199);
  tile(500, 199, 98, 25, ink);
  draw('<g transform="translate(500 199)">');
  for (const dir of [-1, 1]) {
    draw(`<g transform="scale(${dir} 1) rotate(-14)" fill="${paper}">
      <path d="M-10-26c-11 0-18 6-18 17 0 7 3 11 8 14v18a5 5 0 0 0 10 0V6c5 0 8-4 8-10v-14c0-5-3-8-8-8Z"/>
      <rect x="-10" y="-20" width="5" height="16" rx="2.5" fill="${ink}"/>
    </g>`);
  }
  draw("</g>");
  text(500, 282, "Earpiece", 27, 680, ink);
  text(500, 313, "Local MCP server", 21, 400, muted);

  // The host calls Earpiece and receives the results over MCP.
  stroke("M567 199H680M575 192l-8 7 8 7", line, 2.3);
  arrow(680, 199);
  logo("claude-color", 740, 199, 85);
  text(740, 282, "Claude Desktop", 27, 650, ink);
  text(740, 313, "or another MCP host", 21, 400, muted);

  // Claude's connected services sit above the local adapter branches.
  stroke("M740 137V111Q740 54 797 54H916", line, 2.3);
  stroke("M500 336V351Q500 408 557 408H916M819 408Q859 408 859 368V207Q859 172 894 172H916M859 290H916", line, 2.3);
  const groups = [
    ["Connected apps", "Slack, Gmail, Calendar"],
    ["Coding agents", "Orca, Claude Code, Codex"],
    ["Desktop apps", "Control apps via Freefall"],
    ["Your own tools", "Scripts, CLIs, MCP servers"],
  ];
  groups.forEach(([name, detail], i) => {
    const y = 54 + i * 118;
    arrow(916, y);
    text(1106, y - 5, name, 26, 650, ink, "start");
    text(1106, y + 26, detail, 22, 400, muted, "start");
  });

  logo("slack-icon", 954, 54, 37);
  logo("google-gmail", 1008, 54, 40);
  logo("google-calendar", 1062, 54, 37);
  orca(954, 172, 40);
  logo("claude-color", 1008, 172, 40);
  logo("codex-color", 1062, 172, 44);

  // A window with a pointer represents the optional Freefall adapter.
  stroke("M969 306H954Q947 306 947 299V277Q947 270 954 270H996Q1003 270 1003 277V287M947 282H1003M954 276h1M962 276h1", ink, 3.5);
  draw(`<path d="M976 289l25 10-11 4-4 11Z" fill="${ink}"/>`);
  stroke("M1020 275h57M1020 290h44M1020 305h32", muted, 3.5);

  tile(967, 408, 48, 10, ink);
  stroke("M955 400l8 8-8 8M967 416h12", paper, 3.5);
  stroke("M1007 408h15M1014.5 400.5v15", line, 2.5);
  logo("mcp", 1059, 408, 44);

  draw("</g></g>");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1450" height="574" viewBox="0 0 1450 574" role="img" aria-labelledby="title desc" font-family="${sans}">
<title id="title">Talk to your computer from anywhere</title>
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
