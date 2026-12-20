// bun run cover generates both README themes without network access.
import { readFileSync, writeFileSync } from "node:fs";

const asset = name => readFileSync(new URL(`marks/${name}`, import.meta.url), "utf8").trim();
const licenses = ["orca", "lobe-icons"].map(name => asset(`LICENSE-${name}.txt`)).join("\n\n");
const marks = ["openai", "claude-color", "claudecode-color", "codex-color", "orca", "mcp", "slack-icon", "google-gmail", "google-calendar"];
const symbols = marks.map(name => {
  let svg = asset(name + ".svg");
  if (name === "orca") svg = svg.replace("fill:#ffffff", "fill:currentColor");
  // Omit the white app tile behind the Codex glyph.
  if (name === "codex-color") svg = svg.replace(/<path [^>]*fill="#fff"><\/path>/, "");
  const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
  const paths = svg.match(/<svg\s[^>]*>([\s\S]+)<\/svg>/)[1].replace(/<title>.*?<\/title>/, "");
  return `<symbol id="${name}" viewBox="${viewBox}" fill="currentColor" fill-rule="evenodd">${paths}</symbol>`;
}).join("\n");

const desc = "Keep Claude Desktop open with Earpiece connected over MCP. Ask Claude to check today’s calendar and reminders, build a fantasy NFL app in Orca and deploy it to Vercel, or prioritize this morning’s Slack messages. ChatGPT requires remote MCP.";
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
  const arrow = (x, y) => stroke(`M${x - 8} ${y - 7}l8 7-8 7`, line, 2.5);

  // Show what travels with you and what stays running on the computer.
  stroke("M23 19h22q6 0 6 6v42q0 6-6 6H23q-6 0-6-6V25q0-6 6-6ZM29 26h10M30 66h8", ink, 3.5);
  text(76, 57, "Talk from anywhere", 34, 680, ink, "start");
  draw(`<path d="M430 46H489" stroke="${line}" stroke-dasharray="1 9" stroke-width="3" stroke-linecap="round"/>`);
  stroke("M530 57V32q0-5 5-5h44q5 0 5 5v25M522 58h70l-5 7h-60Z", ink, 3.5);
  text(616, 55, "Keep Claude Desktop open with Earpiece connected via MCP.", 26, 500, ink, "start");
  stroke("M14 96H1486", line, 1);
  draw('<g transform="translate(0 112)">');

  // Spoken requests go to the assistant. Only the local branch uses Earpiece.
  const requests = [
    [61, [8, 18, 35, 22, 12, 29, 16, 7], [
      "“Check my calendar and", "reminders. What’s on the", "agenda today?”",
    ]],
    [231, [9, 26, 18, 10, 36, 23, 16, 8], [
      "“Let’s build a fantasy NFL", "app. Start a new project in", "Orca, build it end to end,", "and deploy it to Vercel", "when it’s done.”",
    ]],
    [401, [7, 16, 29, 17, 37, 12, 23, 9], [
      "“Summarize and prioritize", "my Slack messages from", "this morning.”",
    ]],
  ];
  requests.forEach(([y, wave, lines]) => {
    wave.forEach((h, j) => stroke(`M${14 + 6 * j} ${y - h / 2}v${h}`, ink, 4));
    lines.forEach((words, i) => {
      text(77, y + 10 + (i - (lines.length - 1) / 2) * 33, words, 26, 520, ink, "start");
    });
    stroke(`M437 ${y}C505 ${y} 476 231 539 231`, line, 2.3);
  });
  draw('<g transform="translate(100 0)">');
  arrow(439, 231);
  tile(500, 231, 98, 25, ink);
  draw('<g transform="translate(500 231)">');
  for (const dir of [-1, 1]) {
    draw(`<g transform="scale(${dir} 1) rotate(-14)" fill="${paper}">
      <path d="M-10-26c-11 0-18 6-18 17 0 7 3 11 8 14v18a5 5 0 0 0 10 0V6c5 0 8-4 8-10v-14c0-5-3-8-8-8Z"/>
      <rect x="-10" y="-20" width="5" height="16" rx="2.5" fill="${ink}"/>
    </g>`);
  }
  draw("</g>");
  text(500, 314, "Earpiece", 27, 680, ink);
  text(500, 345, "Local MCP server", 21, 400, muted);

  stroke("M567 231H661M575 224l-8 7 8 7", line, 2.3);
  arrow(661, 231);
  draw('<g clip-path="url(#behind-openai)">');
  logo("claude-color", 715, 231, 80);
  draw("</g>");
  logo("openai", 775, 231, 76);
  text(745, 314, "Claude · ChatGPT", 26, 650, ink);
  text(745, 345, "ChatGPT needs remote MCP", 19, 400, muted);

  stroke("M715 174V111Q715 54 772 54H916", line, 2.3);
  stroke("M500 366Q500 408 542 408H916M819 408Q879 408 879 348V207Q879 172 914 172H916M879 290H916", line, 2.3);
  const groups = ["Connected apps", "Coding agents", "Desktop apps", "Your own tools"];
  groups.forEach((name, i) => {
    const y = 54 + i * 118;
    arrow(916, y);
    text(942, y - 5, name, 26, 650, ink, "start");
  });

  const item = (id, name, x, y, size) => {
    logo(id, x, y, size);
    text(x + 25, y + 8, name, 22, 450, ink, "start");
  };
  item("slack-icon", "Slack", 960, 81, 33);
  item("google-gmail", "Gmail", 1090, 81, 35);
  item("google-calendar", "Calendar", 1228, 81, 33);
  item("orca", "Orca", 960, 199, 37);
  item("claudecode-color", "Claude Code", 1070, 199, 36);
  item("codex-color", "Codex", 1270, 199, 46);
  text(1034, 325, "Control apps via Freefall", 22, 400, muted, "start");
  text(1034, 443, "Scripts, CLIs, MCP servers", 22, 400, muted, "start");

  // A window with a pointer represents the optional Freefall adapter.
  draw('<g transform="translate(375 143) scale(0.6)">');
  stroke("M969 306H954Q947 306 947 299V277Q947 270 954 270H996Q1003 270 1003 277V287M947 282H1003M954 276h1M962 276h1", ink, 3.5);
  draw(`<path d="M976 289l25 10-11 4-4 11Z" fill="${ink}"/>`);
  stroke("M1020 275h57M1020 290h44M1020 305h32", muted, 3.5);

  draw('</g><g transform="translate(405 202) scale(0.57)">');
  tile(967, 408, 48, 10, ink);
  stroke("M955 400l8 8-8 8M967 416h12", paper, 3.5);
  stroke("M1007 408h15M1014.5 400.5v15", line, 2.5);
  logo("mcp", 1059, 408, 44);

  draw("</g></g></g>");
  stroke("M14 582H1486", line, 1);
  text(750, 625, "Choose your apps and coding agents, define voice commands, or add your own tools.", 25, 500, ink);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1500" height="650" viewBox="0 0 1500 650" role="img" aria-labelledby="title desc" font-family="${sans}">
<title id="title">Talk to your computer from anywhere</title>
<desc id="desc">${desc}</desc>
<!-- Icon licenses
${licenses}
-->
<defs>
<clipPath id="behind-openai">
  <path clip-rule="evenodd" d="M670 180h150v102H670Z M733 231a42 42 0 1 0 84 0a42 42 0 1 0-84 0Z"/>
</clipPath>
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
  writeFileSync(new URL(`voice-${theme}.svg`, import.meta.url), render(...palette));
}
