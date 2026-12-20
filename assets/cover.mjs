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

const desc = "On a morning walk, you ask for a live map of cafés open early enough to visit on the way home. While it builds, you ask which other projects need your input. Then you check whether the map is ready to share. Your voice assistant reaches Earpiece through an MCP host.";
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
  const shape = (d, fill = ink) => draw(`<path d="${d}" fill="${fill}"/>`);
  const circle = (x, y, r, fill) => draw(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`);
  const group = (x, y, scale = 1) => draw(`<g transform="translate(${x} ${y}) scale(${scale})">`);
  const end = () => draw("</g>");
  const pine = (x, y, scale) => {
    group(x, y, scale);
    shape("M0-75L-13-44H-7L-19-26H-11L-23-7H-2V0H2V-7H23L11-26H19L7-44H13Z");
    end();
  };
  const birds = (x, y) => {
    group(x, y);
    stroke("M0 0q7 0 10 6 2-7 10-9M29 11q5 0 8 5 1-5 7-7", ink, 2.6);
    end();
  };
  const grass = (x, y) => {
    group(x, y);
    stroke("M-5 0l-4-5M0-2l1-8M5 0l5-4", ink, 2.3);
    end();
  };

  // A single skyline behind four landmarks along the same walk.
  draw('<g opacity=".085">');
  shape("M10 133Q99 26 209 92C314 157 350 35 437 89S554 105 624 111Q715 25 846 89T1033 90Q1120 61 1190 133Z");
  end();

  // Sunrise and a park bench.
  circle(146, 80, 34, ink);
  for (let a = -80; a <= 80; a += 20) {
    draw(`<g transform="translate(146 80) rotate(${a})">`);
    stroke("M0-45V-54", ink, 3);
    end();
  }
  shape("M66 133V107Q116 73 173 93T249 107V133Z", paper);
  stroke("M79 100Q118 75 173 93T249 107", ink, 2.8);
  pine(61, 133, 1.15);
  pine(97, 133, .72);
  pine(235, 133, .78);
  shape("M124 98h60v13h-60zM119 116h70v6h-70z");
  stroke("M130 105v28M178 105v28", ink, 4);
  stroke("M26 133H259", ink, 3);
  grass(274, 132);
  birds(222, 35);

  // Arched footbridge and reflections.
  group(450, 133);
  pine(-119, 0, .61);
  pine(115, 0, .95);
  pine(148, 0, .56);
  birds(-63, -99);
  stroke("M-96-26Q0-103 96-26", ink, 3.6);
  for (let x = -96; x <= 96; x += 24) {
    stroke(`M${x} ${-64.5 + 38.5 * (x / 96) ** 2}v26`, ink, 3.5);
  }
  shape("M-103 0Q0-89 103 0H68Q0-64-68 0Z");
  stroke("M-140 0H-69M69 0H155", ink, 3);
  stroke("M-51 2h30M-35 11h46M-3-5h23M29 3h21M24 14h8M-64 10h8", muted, 2.4);
  end();

  // Corner café with a striped awning and a hanging coffee sign.
  group(750, 133);
  shape("M-57-91H57V0H-57Z", paper);
  stroke("M-57 0V-91H57V0M-64-92H64M-115-71h57M-107-71v14M-81-71v14", ink, 4);
  tile(-94, -41, 38, 9, ink);
  shape("M-105-47h17v5a8.5 8.5 0 0 1-17 0Z", paper);
  stroke("M-88-45h2a4 4 0 0 1 0 8h-5M-106-31h22", paper, 2);
  shape("M-47-41h53v32h-53Z M15-41h31V0H15Z");
  stroke("M-20-42v34M22-33h17v15H22Z", paper, 3);
  stroke("M-38-23l7-9M-6-19l7-9", paper, 2);
  for (let i = -4; i <= 4; i++) {
    const color = i % 2 ? paper : ink;
    shape(`M${(i - .5) * 12}-78h12L${(i + .5) * 15}-58a7.5 7.5 0 0 1-15 0Z`, color);
  }
  stroke("M-67.5-58l13.5-20H54l13.5 20" + "a7.5 7.5 0 0 1-15 0".repeat(9), ink, 2.6);
  stroke("M-127 0H128M72-23h43M93-23V0M83 0l10-9 10 9", ink, 3);
  shape("M79-35H95V-31Q95-23 87-23T79-31Z");
  stroke("M95-33q9 3-2 6M87-42c-7-6 7-8 0-15", ink, 2.4);
  end();

  // Home, with a lit window and a chimney.
  group(1050, 133);
  pine(-109, 0, .65);
  pine(-84, 0, .94);
  pine(103, 0, .82);
  birds(-123, -111);
  shape("M-52 0V-55L0-100L52-55V0Z", paper);
  stroke("M-52 0V-55L0-100L52-55V0M-137 0H131", ink, 3.5);
  stroke("M-63-48L0-103L63-48M33-77v-18h8v25", ink, 7);
  shape("M-37 0V-31a13 13 0 0 1 26 0V0ZM4-43h33v29H4Z");
  circle(-17, -19, 2, paper);
  stroke("M20-43v29M4-29h34", paper, 3);
  circle(0, -65, 8, ink);
  grass(64, -3);
  end();

  // Dots trace the route. Each stop lines up with a spoken thought.
  draw(`<path d="M150 176C241 209 330 128 450 176S649 127 750 176S977 136 1050 176" fill="none" stroke="${ink}" stroke-width="3.8" stroke-linecap="round" stroke-dasharray="0.1 11"/>`);
  const stops = [
    ["On your morning walk", "“I wish I knew which cafés", "were open this early.”"],
    ["By the river", "“Build me a live map I can", "try on the walk home.”"],
    ["Over coffee", "“What’s waiting on me", "across my other projects?”"],
    ["Almost home", "“How’d the map turn out?", "Can I share it yet?”"],
  ];
  stops.forEach(([place, first, second], i) => {
    const x = 150 + 300 * i;
    circle(x, 176, 15, paper);
    circle(x, 176, 11, ink);
    circle(x, 176, 4.5, paper);
    text(x, 230, place, 24, 650, ink);
    text(x, 265, first, 21, 400, muted);
    text(x, 292, second, 21, 400, muted);
  });

  // The voice conversation and the tools it reaches.
  draw('<g opacity=".35">');
  stroke("M24 333H1176", line, 1.5);
  end();
  const label = (x, name) => text(x, 396, name, 21, 600, ink, "start");
  for (const x of [247, 468, 689]) {
    stroke(`M${x} 388h34m-6-5 6 5-6 5M${x + 6} 383l-6 5 6 5`, line, 2);
  }
  [8, 21, 35, 14, 26, 10].forEach((h, i) =>
    stroke(`M${26 + i * 7} ${388 - h / 2}v${h}`, ink, 4.5));
  label(77, "Voice assistant");
  logo("mcp", 324, 388, 36);
  label(353, "MCP host");
  tile(554, 388, 46, 12, ink);
  group(554, 388, .51);
  for (const dir of [-1, 1]) {
    draw(`<g transform="scale(${dir} 1) rotate(-14)" fill="${paper}">
      <path d="M-10-26c-11 0-18 6-18 17 0 7 3 11 8 14v18a5 5 0 0 0 10 0V6c5 0 8-4 8-10v-14c0-5-3-8-8-8Z"/>
      <rect x="-10" y="-20" width="5" height="16" rx="2.5" fill="${ink}"/>
    </g>`);
  }
  end();
  label(589, "Earpiece");
  tile(760, 388, 40, 11, "#0874de");
  logo("orca", 760, 388, 32);
  label(790, "Orca");
  logo("claude-color", 887, 388, 38);
  label(916, "Claude Code");
  logo("codex-color", 1081, 388, 42);
  label(1109, "Codex");

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="438" viewBox="0 0 1200 438" role="img" aria-labelledby="title desc" font-family="${sans}">
<title id="title">A morning walk with Earpiece</title>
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
