// Run bun run cover to regenerate the README images for both GitHub themes.
import { writeFileSync } from "node:fs";

const themes = {
  light: {
    bg: "#ffffff", panel: "#f6f8fa", border: "#c8d1db", text: "#1f2328", muted: "#536171",
    request: "#0969da", requestBg: "#ddf4ff", result: "#16753c", resultBg: "#dafbe1",
    approval: "#815600", approvalBg: "#fff4c0",
  },
  dark: {
    bg: "#0d1117", panel: "#151b23", border: "#404c5c", text: "#f0f6fc", muted: "#a7b3c2",
    request: "#65b2ff", requestBg: "#102f56", result: "#62d88b", resultBg: "#103b26",
    approval: "#f0bc58", approvalBg: "#392d10",
  },
};

const sans = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const mono = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const icons = {
  host: "M3 4h26v19H3z M11 29h10 M16 23v6 M8 10l4 4-4 4 M16 18h6",
  server: "M3 4h26v10H3z M3 18h26v10H3z M8 9h1 M8 23h1 M20 9h4 M20 23h4",
  cli: "M4 7l9 9-9 9 M16 25h12",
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
  const icon = (x, y, name, color = "muted") => {
    draw(`<g transform="translate(${x} ${y})">`);
    path(icons[name], color, 2.2);
    draw("</g>");
  };
  const arrow = (from, to, y, color, label) => {
    const dx = Math.sign(from - to) * 8;
    path(`M${from} ${y}H${to}m${dx} -5L${to} ${y}l${dx} 5`, color, 2.5);
    if (label) text((from + to) / 2, y + (from < to ? -10 : 23), label, 14, color, 600, true);
  };

  rect(0, 0, 1120, 560, "bg", null, 0);
  rect(269, 14, 837, 532, "panel", "border", 20);
  text(307, 52, "Your computer", 18, "muted", 600);
  arrow(520, 556, 46, "request");
  text(568, 51, "Tool call", 15, "muted");
  arrow(696, 660, 46, "result");
  text(709, 51, "Result", 15, "muted");

  // One request and its spoken response, shown on the same device.
  rect(34, 78, 188, 331, "bg", "text", 28);
  rect(98, 92, 60, 7, "text", null, 4);
  rect(48, 126, 160, 76, "requestBg", null);
  text(128, 157, "“What does this", 17, "text", 500, true);
  text(128, 181, "dialog say?”", 17, "text", 500, true);
  [10, 20, 34, 17, 46, 64, 32, 19, 45, 29, 14, 25, 10].forEach((h, i) =>
    path(`M${62 + i * 11} ${251 - h / 2}v${h}`, "request", 5));
  rect(48, 300, 160, 76, "resultBg", null);
  text(128, 331, "“It’s asking you", 17, "text", 500, true);
  text(128, 355, "to sign in.”", 17, "text", 500, true);
  rect(94, 391, 68, 4, "text", null, 2);
  text(128, 449, "Voice assistant", 21, "text", 650, true);
  text(128, 476, "Phone or computer", 16, "muted", 400, true);
  text(128, 501, "Picks a tool and speaks", 15, "muted", 400, true);
  text(128, 521, "the answer.", 15, "muted", 400, true);

  rect(308, 122, 180, 264);
  icon(327, 145, "host");
  text(328, 209, "MCP host", 21, "text", 650);
  text(328, 236, "Claude Desktop", 16, "muted");
  text(328, 282, "Starts Earpiece", 16);
  text(328, 305, "and relays calls", 16);
  text(328, 328, "and results.", 16);
  text(328, 362, "Keep it open.", 15, "muted");

  rect(580, 122, 218, 264);
  icon(599, 145, "server", "request");
  text(600, 209, "Earpiece", 22, "text", 650);
  text(600, 236, "Local MCP server", 16, "muted");
  text(600, 279, "Calls an adapter.", 16);
  text(600, 304, "Tracks tasks across", 16);
  text(600, 327, "apps and agents.", 16);
  code(600, 362, "tasks   check_in", "request");

  // Leave an opening in the computer outline for the call and screenshot.
  rect(267, 187, 6, 133, "panel", null, 0);
  arrow(228, 301, 219, "request", "Call");
  arrow(301, 228, 285, "result", "JPEG");
  arrow(495, 573, 219, "request", "MCP");
  arrow(573, 495, 285, "result", "JPEG");
  text(534, 257, "stdio", 14, "muted", 500, true, mono);

  rect(881, 76, 203, 154);
  icon(898, 90, "cli");
  text(938, 112, "CLI adapters", 18, "text", 650);
  text(899, 147, "Orca, Claude Code,", 16);
  text(899, 170, "Codex and any CLI", 16);
  text(899, 193, "in tmux.", 16);
  arrow(805, 874, 154, "request", "CLI");
  arrow(874, 805, 191, "result", "Text");

  rect(881, 251, 203, 269);
  icon(898, 266, "desktop", "request");
  text(939, 290, "Freefall", 20, "text", 650);
  code(899, 319, "freefall mcp", "request");
  text(899, 351, "Optional screen access", 15);
  text(899, 373, "and desktop control.", 15);
  rect(898, 397, 169, 104, "approvalBg", null, 10);
  text(911, 422, "Desktop tasks", 16, "approval", 650);
  text(911, 445, "Approve starts and", 15);
  text(911, 465, "stops. Dry runs are", 15);
  text(911, 485, "the default.", 15);
  arrow(805, 874, 300, "request", "MCP");
  arrow(874, 805, 350, "result", "JPEG");

  path("M689 387V424", "border", 2);
  rect(308, 424, 490, 96);
  icon(326, 452, "files");
  code(379, 462, "config.yaml", "text");
  code(379, 491, "tasks.yaml", "text");
  text(501, 462, "Settings and voice commands", 16, "muted");
  text(501, 491, "Task records without screenshots", 16, "muted");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="560" viewBox="0 0 1120 560" role="img" aria-labelledby="title desc">
<title id="title">Earpiece voice and screen workflow</title>
<desc id="desc">A voice assistant asks Earpiece for a screenshot through Claude Desktop. The optional Freefall adapter returns a JPEG and the assistant reads the dialog aloud. Other adapters use command-line tools. Earpiece keeps task records locally.</desc>
${parts.join("\n")}
</svg>\n`;
}

for (const [name, palette] of Object.entries(themes)) {
  writeFileSync(new URL(`cover-${name}.svg`, import.meta.url), render(palette));
}
