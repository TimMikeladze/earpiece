// Run bun run cover to regenerate the README images for both GitHub themes.
import { writeFileSync } from "node:fs";

const themes = {
  light: {
    bg: "#ffffff", panel: "#f6f8fa", border: "#c8d1db", text: "#1f2328", muted: "#536171",
    request: "#0969da", requestBg: "#ddf4ff", result: "#16753c", resultBg: "#dafbe1",
    focus: "#eef6ff", focusBorder: "#82b7f6",
  },
  dark: {
    bg: "#0d1117", panel: "#151b23", border: "#404c5c", text: "#f0f6fc", muted: "#a7b3c2",
    request: "#65b2ff", requestBg: "#102f56", result: "#62d88b", resultBg: "#103b26",
    focus: "#102439", focusBorder: "#316998",
  },
};

const sans = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const mono = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const icons = {
  host: "M3 4h26v19H3z M11 29h10 M16 23v6 M8 10l4 4-4 4 M16 18h6",
  server: "M3 4h26v10H3z M3 18h26v10H3z M8 9h1 M8 23h1 M20 9h4 M20 23h4",
  branch: "M8 10v12 M8 10a4 4 0 1 1 .01 0 M8 30a4 4 0 1 1 .01 0 M24 10a4 4 0 1 1 .01 0 M24 10q0 8-8 8t-8 5",
  code: "M10 8l-8 8 8 8 M22 8l8 8-8 8 M19 4l-6 24",
  cli: "M4 7l9 9-9 9 M16 25h12",
  add: "M16 5v22 M5 16h22",
  desktop: "M3 6h26v20H3z M3 12h26 M8 9h.2 M12 9h.2 M17 17l8 4-4 1-1 4z",
  files: "M2 8h11l3 4h14v15H2z M3 17h26",
};

function render(p) {
  const parts = [];
  const draw = fragment => parts.push(fragment);
  const rect = (x, y, w, h, fill = "bg", stroke = "border", r = 14) =>
    draw(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${p[fill]}" stroke="${p[stroke] ?? "none"}" stroke-width="1.5"/>`);
  const path = (d, color, width = 2) =>
    draw(`<path d="${d}" fill="none" stroke="${p[color]}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`);
  const text = (x, y, s, size = 16, color = "text", weight = 400, center = false, font = sans) =>
    draw(`<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${center ? "middle" : "start"}" fill="${p[color]}">${escape(s)}</text>`);
  const code = (x, y, s, color = "muted") => text(x, y, s, 14, color, 500, false, mono);
  const icon = (x, y, name, color = "muted", scale = 1) => {
    draw(`<g transform="translate(${x} ${y}) scale(${scale})">`);
    path(icons[name], color, 2.2);
    draw("</g>");
  };
  const arrow = (from, to, y, color, label) => {
    const dx = Math.sign(from - to) * 8;
    path(`M${from} ${y}H${to}m${dx} -5L${to} ${y}l${dx} 5`, color, 2.5);
    if (label) text((from + to) / 2, y + (from < to ? -10 : 23), label, 14, color, 600, true);
  };

  rect(0, 0, 1120, 520, "bg", null, 0);
  rect(252, 14, 854, 492, "panel", "border", 20);
  text(290, 56, "Your computer", 19, "text", 600);
  arrow(516, 550, 50, "request");
  text(562, 55, "Tool call", 15, "muted");
  arrow(690, 656, 50, "result");
  text(702, 55, "Result", 15, "muted");

  // The example follows an existing task through check_in.
  rect(18, 56, 192, 328, "bg", "text", 28);
  rect(84, 70, 60, 7, "text", null, 4);
  rect(32, 106, 164, 74, "requestBg", null);
  text(114, 137, "“How’s the", 18, "text", 500, true);
  text(114, 160, "checkout fix?”", 18, "text", 500, true);
  [10, 20, 34, 17, 46, 64, 32, 19, 45, 29, 14, 25, 10].forEach((h, i) =>
    path(`M${48 + i * 11} ${228 - h / 2}v${h}`, "request", 5));
  rect(32, 276, 164, 74, "resultBg", null);
  text(114, 307, "“Codex is running", 17, "text", 500, true);
  text(114, 330, "the tests.”", 17, "text", 500, true);
  rect(80, 366, 68, 4, "text", null, 2);
  text(114, 421, "Voice assistant", 21, "text", 650, true);
  text(114, 448, "Picks a tool and reads", 16, "muted", 400, true);
  text(114, 470, "the answer aloud.", 16, "muted", 400, true);

  rect(290, 92, 176, 264);
  icon(309, 114, "host");
  text(310, 181, "MCP host", 21, "text", 650);
  text(310, 206, "Claude Desktop", 16, "muted");
  text(310, 250, "Starts Earpiece", 16);
  text(310, 273, "and relays calls", 16);
  text(310, 296, "and results.", 16);
  text(310, 331, "Keep it open.", 15, "muted");

  rect(554, 92, 220, 264, "focus", "focusBorder");
  icon(574, 114, "server", "request");
  text(574, 181, "Earpiece", 26, "text", 700);
  text(574, 206, "Local MCP server", 16, "muted");
  text(574, 250, "Finds the task and", 17);
  text(574, 273, "reads the agent’s", 17);
  text(574, 296, "latest output.", 17);
  code(574, 331, "check_in", "request");

  // Leave an opening in the computer outline for the request and reply.
  rect(250, 157, 5, 140, "panel", null, 0);
  arrow(216, 284, 190, "request", "Call");
  arrow(284, 216, 258, "result", "Reply");
  arrow(473, 547, 190, "request", "MCP");
  arrow(547, 473, 258, "result", "Result");
  text(510, 229, "stdio", 14, "muted", 500, true, mono);
  arrow(781, 832, 230, "request");
  arrow(832, 781, 265, "result");

  // Keep the integrations in one list so the diagram gives each the same weight.
  rect(839, 37, 244, 445);
  text(859, 71, "Adapters", 21, "text", 650);
  const rows = [
    ["branch", "Orca", "Agents and worktrees"],
    ["code", "Claude Code", "Tasks and plan mode"],
    ["cli", "Codex", "Tasks and questions"],
    ["host", "tmux", "Any command-line tool"],
    ["desktop", "Freefall", "Optional desktop control"],
    ["add", "Your own adapter", "A CLI or MCP server"],
  ];
  rows.forEach(([glyph, name, detail], i) => {
    const y = 88 + i * 64;
    path(`M858 ${y}h206`, "border", 1);
    icon(858, y + 20, glyph, "muted", 0.74);
    text(893, y + 26, name, 17, "text", 600);
    text(893, y + 47, detail, 15, "muted");
  });

  path("M664 357V390", "border", 2);
  rect(290, 390, 484, 92);
  icon(309, 419, "files");
  code(360, 428, "config.yaml", "text");
  code(360, 457, "tasks.yaml", "text");
  text(481, 428, "Settings and voice commands", 16, "muted");
  text(481, 457, "Task IDs and session details", 16, "muted");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="520" viewBox="0 0 1120 520" role="img" aria-labelledby="title desc">
<title id="title">Checking in on a coding task with Earpiece</title>
<desc id="desc">You ask how the checkout fix is going. Claude Desktop passes the check_in call to Earpiece, which looks up the task and reads the latest output. The assistant tells you Codex is running the tests.</desc>
${parts.join("\n")}
</svg>\n`;
}

for (const [name, palette] of Object.entries(themes)) {
  writeFileSync(new URL(`cover-${name}.svg`, import.meta.url), render(palette));
}
