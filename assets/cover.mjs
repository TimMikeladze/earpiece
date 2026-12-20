// bun run cover writes self-contained images for both GitHub themes.
import { readFileSync, writeFileSync } from "node:fs";

const source = name => readFileSync(new URL(`cover/${name}`, import.meta.url));
const photo = source("walk.jpg").toString("base64");
const licenses = ["orca", "lobe-icons"].map(name =>
  source(`LICENSE-${name}.txt`).toString().trim()).join("\n\n");
const themes = {
  light: {
    page: "#fffaf1", ink: "#10213d", secondary: "#46566e", rule: "#d9d9d2",
    voice: "#1646cf", wave: "#98dcff", connector: "#76859d",
    reply: "#d5f5dc", answer: "#104832", success: "#0c7650",
    orange: "#fff0dc", violet: "#e9e7ff", blue: "#dcecff",
  },
  dark: {
    page: "#0d1930", ink: "#f7f9ff", secondary: "#b8c9df", rule: "#30415e",
    voice: "#204cc9", wave: "#96e2ff", connector: "#96acce",
    reply: "#103f39", answer: "#e0ffed", success: "#6ce6ad",
    orange: "#492c25", violet: "#2c2b55", blue: "#153a60",
  },
};

const marks = {};
for (const name of ["claude-color", "orca", "vercel", "codex-color", "github"]) {
  const svg = source(name + ".svg").toString();
  const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
  const body = svg.match(/<svg\s[^>]*>([\s\S]+)<\/svg>/)[1].replace(/<title>.*?<\/title>/, "");
  marks[name] = `<symbol id="${name}" viewBox="${viewBox}" fill="currentColor" fill-rule="evenodd">${body}</symbol>`;
}

const title = "A walk with Earpiece";
const description = "A walker wearing AirPods asks for a trail map in Orca and a Vercel preview. Claude Desktop passes the request to Earpiece. While Codex builds, the walker checks on Checkout, Mobile and Docs, then sends the docs agent a decision.";
const family = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

function render(p) {
  const parts = [];
  const draw = fragment => parts.push(fragment);
  const rect = (x, y, w, h, color, radius) =>
    draw(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" rx="${radius}"/>`);
  const stroke = (d, color, width = 2) =>
    draw(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const text = (x, y, value, size, weight = 500, color = p.ink, anchor = "start") =>
    draw(`<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${value}</text>`);
  const logo = (name, cx, cy, size, color = p.ink) =>
    draw(`<use xlink:href="#${name}" x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" color="${color}"/>`);
  const wave = (x, y, color, scale = 1) => {
    [10, 23, 36, 18, 28, 13, 6].forEach((height, i) =>
      stroke(`M${x + i * 6 * scale} ${y - height * scale / 2}v${height * scale}`, color, 3.6 * scale));
  };
  const speak = (y, words) => {
    rect(510, y, 660, 62, p.voice, 20);
    wave(532, y + 31, p.wave, 0.8);
    text(581, y + 39, words, 22, 600, "#fff");
  };

  rect(0, 0, 1200, 720, p.page, 0);
  draw(`<image width="480" height="720" xlink:href="data:image/jpeg;base64,${photo}"/>`);

  // The tail points back to the walker. The rest of the conversation stays clear of the scene.
  rect(451, 28, 719, 112, p.voice, 26);
  draw(`<path d="M455 79Q423 119 343 136Q423 140 485 108Z" fill="${p.voice}"/>`);
  wave(477, 84, p.wave);
  text(537, 75, "Start a new project in Orca. Build a trail map", 27, 650, "#fff");
  text(537, 111, "and deploy a preview to Vercel.", 27, 650, "#fff");

  // The agent running in Orca uses the Vercel CLI. Vercel is not an Earpiece adapter.
  const flow = [
    [587, "Claude Desktop", "MCP host"],
    [757, "Earpiece", "Starts a task"],
    [927, "Orca", "Runs Codex"],
    [1097, "Vercel", "Hosts the preview"],
  ];
  for (const [index, [x, label, detail]] of flow.entries()) {
    if (index) stroke(`M${x - 124} 197h78m-8 -7l8 7-8 7`, p.connector, 2.5);
    text(x, 253, label, 19, 680, p.ink, "middle");
    text(x, 276, detail, 16, 450, p.secondary, "middle");
  }
  rect(558, 168, 58, 58, p.orange, 17);
  logo("claude-color", 587, 197, 42);
  rect(728, 168, 58, 58, p.voice, 17);
  wave(739, 197, "#fff");
  rect(898, 168, 58, 58, "#0969cb", 17);
  logo("orca", 927, 197, 45);
  rect(1068, 168, 58, 58, "#080a11", 17);
  logo("vercel", 1097, 198, 38, "#fff");

  speak(304, "While that builds, how are my other projects doing?");
  const projects = [
    ["codex-color", p.violet, "Checkout", "Codex fixed the cart bug. All 18 tests pass."],
    ["github", p.blue, "Mobile", "The iOS app’s pull request is ready to review."],
    ["claude-color", p.orange, "Docs", "Claude asks, “Bun or npm in the quickstart?”"],
  ];
  projects.forEach(([mark, fill, project, update], i) => {
    const y = 407 + i * 57;
    if (i) stroke(`M520 ${y - 28}H1160`, p.rule, 1.3);
    rect(520, y - 20, 40, 40, fill, 12);
    logo(mark, 540, y, 28);
    text(577, y + 7, project, 20, 680);
    text(705, y + 7, update, 20, 450);
  });

  speak(564, "Tell Claude to use Bun. Is the map ready?");
  rect(510, 637, 660, 58, p.reply, 20);
  draw(`<circle cx="546" cy="666" r="13" fill="${p.success}"/>`);
  stroke("M540 666l4 4 8-9", p.reply, 3);
  text(581, 674, "I told Claude. Your trail map is ready on Vercel.", 21, 600, p.answer);

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="720" viewBox="0 0 1200 720" role="img" aria-labelledby="title desc" font-family="${family}">
<title id="title">${title}</title>
<desc id="desc">${description}</desc>
<!-- Product icon licenses
${licenses}
-->
<defs><clipPath id="frame"><rect width="1200" height="720" rx="26"/></clipPath>
${Object.values(marks).join("\n")}</defs>
<g clip-path="url(#frame)">
${parts.join("\n")}
</g></svg>\n`;
}

for (const [name, palette] of Object.entries(themes)) {
  writeFileSync(new URL(`cover-${name}.svg`, import.meta.url), render(palette));
}
