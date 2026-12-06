// Generates assets/cover-light.svg and assets/cover-dark.svg, the README cover.
// Both files come from one layout; only the palette differs. Run: node assets/cover.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const W = 1430;
const H = 680;

const palettes = {
  light: {
    bg: "#ffffff", panel: "#f6f8fa", box: "#ffffff", border: "#d0d7de", mac: "#f6f8fa",
    text: "#1f2328", muted: "#59636e", chip: "#eff2f5",
    request: "#0969da", result: "#1a7f37", gate: "#9a6700", gateBg: "#fff8c5",
    phone: "#1f2328", screen: "#ffffff", bubble: "#ddf4ff", replyBubble: "#dafbe1", person: "#59636e",
  },
  dark: {
    bg: "#0d1117", panel: "#151b23", box: "#0d1117", border: "#3d444d", mac: "#151b23",
    text: "#f0f6fc", muted: "#9198a1", chip: "#212830",
    request: "#4493f8", result: "#3fb950", gate: "#d29922", gateBg: "#2e2410",
    phone: "#9198a1", screen: "#0d1117", bubble: "#0c2d6b", replyBubble: "#0f3a1f", person: "#9198a1",
  },
};

const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function text(x, y, value, { size = 15, cls = "t", weight = 400, anchor = "start", mono = false } = {}) {
  return '<text x="' + x + '" y="' + y + '" class="' + cls + '" font-size="' + size + '" font-weight="' + weight +
    '" text-anchor="' + anchor + '" font-family="' + (mono ? MONO : SANS) + '">' + esc(value) + "</text>";
}

function lines(x, y, values, opts = {}) {
  const step = opts.step ?? Math.round((opts.size ?? 15) * 1.4);
  return values.map((v, i) => text(x, y + i * step, v, opts)).join("");
}

const rect = (x, y, w, h, cls, rx = 10, extra = "") =>
  '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rx + '" class="' + cls + '"' + extra + "/>";

function chip(x, y, label, { cls = "chip", tcls = "t", size = 11 } = {}) {
  const w = Math.round(label.length * size * 0.6 + 12);
  return { w, svg: rect(x, y, w, 24, cls, 6) + text(x + w / 2, y + 16.5, label, { size, cls: tcls, anchor: "middle", mono: true }) };
}

function chipRow(x, y, labels, gap = 5) {
  let out = "";
  for (const label of labels) {
    const c = chip(x, y, label);
    out += c.svg;
    x += c.w + gap;
  }
  return out;
}

// A horizontal arrow with a label sitting on a background plate above or below it.
function arrow(x1, x2, y, kind, label, below = false) {
  const dir = x2 > x1 ? 1 : -1;
  const tip = x2 - dir * 1;
  const head = '<path d="M' + tip + " " + y + " l" + (-dir * 9) + " -5 v10 z\" class=\"" + kind + 'Fill"/>';
  const line = '<line x1="' + x1 + '" y1="' + y + '" x2="' + (x2 - dir * 8) + '" y2="' + y + '" class="' + kind + 'Line"/>';
  const ly = below ? y + 20 : y - 9;
  const pw = Math.round(label.length * 11.5 * 0.6 + 8);
  // The plate hides the dashed computer border where a label crosses it.
  const inMac = (x1 + x2) / 2 > MAC.x + 20;
  const plate = '<rect x="' + ((x1 + x2) / 2 - pw / 2) + '" y="' + (ly - 12) + '" width="' + pw + '" height="16" class="' + (inMac ? "plateMac" : "plate") + '"/>';
  return line + head + plate + text((x1 + x2) / 2, ly, label, { size: 11.5, cls: kind + "Text", anchor: "middle", mono: true });
}

function vArrow(x, y1, y2, kind) {
  const dir = y2 > y1 ? 1 : -1;
  return '<line x1="' + x + '" y1="' + y1 + '" x2="' + x + '" y2="' + (y2 - dir * 8) + '" class="' + kind + 'Line"/>' +
    '<path d="M' + x + " " + y2 + " l-5 " + (-dir * 9) + " h10 z\" class=\"" + kind + 'Fill"/>';
}

// Column geometry. Boxes share a top and bottom so the arrows line up.
const TOP = 160, BOTTOM = 440, REQ = 270, RES = 330;
const HU = { x: 28, w: 150 };   // you, the person speaking
const A = { x: 242, w: 132 };   // phone or computer running the assistant app
const B = { x: 446, w: 136 };   // voice assistant
const C = { x: 660, w: 156 };   // MCP host
const D = { x: 894, w: 266 };   // Earpiece
const E = { x: 1230, w: 164 };  // runtimes
const MAC = { x: 628, y: 108, w: 786, h: 548 };

// A speech bubble with a tail pointing at the person's head: down from above, up from below.
function speech(y, cls, quote, tailUp) {
  const x = HU.x, w = HU.w, h = 54, cx = x + w / 2;
  const tail = tailUp
    ? '<path d="M' + (cx - 8) + " " + y + " l8 -10 l8 10 z\" class=\"" + cls + '"/>'
    : '<path d="M' + (cx - 8) + " " + (y + h) + " l8 10 l8 -10 z\" class=\"" + cls + '"/>';
  return rect(x, y, w, h, cls, 12) + tail + lines(cx, y + 22, quote, { size: 13, anchor: "middle", step: 17 });
}

function person() {
  const cx = HU.x + HU.w / 2, hy = 262;
  // Sound arcs leave the mouth side of the head toward the phone.
  let waves = "";
  [12, 20, 28].forEach((r, i) => {
    const x0 = cx + 22 + i * 7;
    waves += '<path d="M' + x0 + " " + (hy - r / 2) + " q" + (r / 3) + " " + (r / 2) + " 0 " + r + '" class="wave"/>';
  });
  return speech(TOP + 8, "bubble", ["\u201cPut three agents", "on the login bug.\u201d"], false) +
    '<circle cx="' + cx + '" cy="' + hy + '" r="20" class="person"/>' +
    '<path d="M' + (cx - 38) + " 330 q0 -44 38 -44 q38 0 38 44 z\" class=\"person\"/>" +
    waves +
    speech(352, "replyBubble", ["\u201cThree agents are", "racing on it.\u201d"], true);
}

function phone() {
  const x = A.x + 6, y = TOP, w = 120, h = BOTTOM - TOP;
  const cx = x + w / 2;
  let bars = "";
  const heights = [10, 22, 34, 18, 40, 26, 14, 30, 20, 10];
  heights.forEach((bh, i) => {
    bars += '<rect x="' + (cx - 47 + i * 10) + '" y="' + (y + 196 - bh / 2) + '" width="5" height="' + bh + '" rx="2.5" class="requestFill"/>';
  });
  return rect(x, y, w, h, "phone", 20) +
    rect(x + 6, y + 6, w - 12, h - 12, "screen", 15) +
    rect(cx - 18, y + 14, 36, 7, "notch", 3.5) +
    text(cx, y + 48, "Assistant", { size: 14, weight: 600, anchor: "middle" }) +
    text(cx, y + 66, "voice mode", { size: 12, cls: "m", anchor: "middle" }) +
    rect(x + 14, y + 86, w - 28, 54, "bubble", 10) +
    lines(cx, y + 108, ["Using", "earpiece"], { size: 12.5, anchor: "middle", step: 17 }) +
    bars +
    text(cx, y + 250, "listening", { size: 12, cls: "m", anchor: "middle" });
}

function box(col, title, sub, body) {
  return rect(col.x, TOP, col.w, BOTTOM - TOP, "box") +
    text(col.x + 16, TOP + 30, title, { size: 17, weight: 600 }) +
    (sub ? text(col.x + 16, TOP + 50, sub, { size: 12, cls: "m", mono: true }) : "") +
    body;
}

function runtime(y, h, title, sub, body, bodyOpts = { size: 13, step: 17 }) {
  return rect(E.x, y, E.w, h, "box") +
    text(E.x + 14, y + 24, title, { size: 15, weight: 600 }) +
    text(E.x + 14, y + 42, sub, { size: 12, cls: "m", mono: true }) +
    lines(E.x + 14, y + (bodyOpts.mono ? 58 : 62), body, bodyOpts);
}

function render(p) {
  const style = "<style>" +
    ".t{fill:" + p.text + "}.m{fill:" + p.muted + "}" +
    ".box{fill:" + p.box + ";stroke:" + p.border + ";stroke-width:1.5}" +
    ".panel{fill:" + p.panel + ";stroke:" + p.border + ";stroke-width:1.5}" +
    ".mac{fill:" + p.mac + ";stroke:" + p.border + ";stroke-width:1.5;stroke-dasharray:7 6}" +
    ".chip{fill:" + p.chip + ";stroke:" + p.border + ";stroke-width:1}" +
    ".gate{fill:" + p.gateBg + ";stroke:" + p.gate + ";stroke-width:1}.gateText{fill:" + p.gate + "}" +
    ".phone{fill:" + p.phone + "}.screen{fill:" + p.screen + "}.notch{fill:" + p.phone + "}" +
    ".bubble{fill:" + p.bubble + "}.replyBubble{fill:" + p.replyBubble + "}.person{fill:" + p.person + "}" +
    ".wave{fill:none;stroke:" + p.request + ";stroke-width:2.5;stroke-linecap:round}" +
    ".plate{fill:" + p.bg + "}.plateMac{fill:" + p.mac + "}" +
    ".requestLine{stroke:" + p.request + ";stroke-width:2.5}.requestFill{fill:" + p.request + "}.requestText{fill:" + p.request + "}" +
    ".resultLine{stroke:" + p.result + ";stroke-width:2.5}.resultFill{fill:" + p.result + "}.resultText{fill:" + p.result + "}" +
    ".fsLine{stroke:" + p.muted + ";stroke-width:1.5;stroke-dasharray:4 4}.fsFill{fill:" + p.muted + "}" +
    "</style>";

  const parts = [];
  parts.push(rect(0, 0, W, H, "bg", 0, ' fill="' + p.bg + '"'));
  parts.push(text(28, 50, "earpiece", { size: 26, weight: 700 }));
  parts.push(text(28, 78, "How a spoken request reaches an app on your computer, and how the answer gets back to you.", { size: 15, cls: "m" }));

  // Your computer: macOS, Linux, anything that runs Node.js and an MCP host
  parts.push(rect(MAC.x, MAC.y, MAC.w, MAC.h, "mac", 16));
  parts.push(text(MAC.x + 18, MAC.y + 30, "Your computer", { size: 14, weight: 600, cls: "m" }));

  // You, then the device you talk into
  parts.push(person());
  parts.push(text(HU.x + HU.w / 2, BOTTOM + 30, "You", { size: 17, weight: 600, anchor: "middle" }));
  parts.push(text(HU.x + HU.w / 2, BOTTOM + 50, "talk and listen", { size: 12.5, cls: "m", anchor: "middle" }));
  parts.push(phone());
  parts.push(text(A.x + 66, BOTTOM + 30, "Phone or computer", { size: 17, weight: 600, anchor: "middle" }));
  parts.push(text(A.x + 66, BOTTOM + 50, "assistant app", { size: 12.5, cls: "m", anchor: "middle" }));

  // Voice assistant
  parts.push(box(B, "Assistant", "e.g. Claude", lines(B.x + 16, TOP + 84, [
    "Hears you and", "picks a tool from", "its description", "and Earpiece's", "instructions.",
  ], { size: 14 }) + lines(B.x + 16, TOP + 196, ["Speaks the", "result back."], { size: 14 })));

  // MCP host
  parts.push(box(C, "MCP host", "Claude Desktop", lines(C.x + 16, TOP + 84, [
    "Starts Earpiece", "as a local MCP", "server and runs", "its tool calls.", "Must stay open.",
  ], { size: 14 }) + text(C.x + 16, TOP + 186, "registered in", { size: 12.5, cls: "m" }) +
    lines(C.x + 16, TOP + 206, ["claude_desktop_", "config.json"], { size: 12, mono: true, step: 16 })));

  // Earpiece
  const g = chip(D.x + 16, TOP + 220, "confirmed: true", { cls: "gate", tcls: "gateText" });
  parts.push(box(D, "earpiece", "server.ts, JSON-RPC over stdio",
    chipRow(D.x + 16, TOP + 66, ["initialize", "tools/list", "tools/call"]) +
    lines(D.x + 16, TOP + 118, [
      "tasks, check_in",
      "orca_*      17 tools",
      "claude_*, codex_*",
      "term_*",
      "commands in config.yaml",
    ], { size: 13, mono: true, step: 21 }) +
    g.svg + text(D.x + 16, TOP + 266, "needed to stop, close or move", { size: 12.5, cls: "m" })));

  // Runtimes
  parts.push(text(E.x, TOP - 12, "built-in adapters", { size: 12.5, cls: "m" }));
  parts.push(runtime(TOP, 112, "Orca", "orca CLI", ["Worktree and branch", "per task. Agent runs", "in an Orca terminal."]));
  parts.push(runtime(TOP + 120, 84, "tmux", "tmux sessions", ["Claude Code, Codex,", "any CLI agent."]));
  parts.push(runtime(TOP + 212, 68, "Questions", "claude -p", ["codex exec"], { size: 12, cls: "m", mono: true, step: 16 }));
  parts.push(text(E.x + E.w - 14, TOP + 236, "read-only", { size: 12, cls: "m", anchor: "end" }));

  // Request and result arrows between columns
  const gap = (l, r) => [l.x + l.w + (l === A ? -6 : 0), r.x];
  parts.push(arrow(HU.x + HU.w, A.x + 6, REQ, "request", "you say"));
  parts.push(arrow(A.x + 6, HU.x + HU.w, RES, "result", "you hear", true));
  const [a1, a2] = gap(A, B), [b1, b2] = gap(B, C), [c1, c2] = gap(C, D), [d1, d2] = gap(D, E);
  parts.push(arrow(a1, a2, REQ, "request", "audio"));
  parts.push(arrow(a2, a1, RES, "result", "speech", true));
  parts.push(arrow(b1, b2, REQ, "request", "tool call"));
  parts.push(arrow(b2, b1, RES, "result", "result", true));
  parts.push(arrow(c1, c2, REQ, "request", "tools/call"));
  parts.push(arrow(c2, c1, RES, "result", "text", true));
  parts.push(arrow(d1, d2, REQ, "request", "execFile"));
  parts.push(arrow(d2, d1, RES, "result", "output", true));

  // File system row
  const FS = 500, FSH = 132;
  parts.push(rect(D.x, FS, D.w, FSH, "panel"));
  parts.push(text(D.x + 16, FS + 28, "~/.earpiece", { size: 14, weight: 600, mono: true }));
  parts.push(lines(D.x + 16, FS + 56, ["config.yaml", "tasks.yaml"], { size: 13, mono: true, step: 22 }));
  parts.push(lines(D.x + 132, FS + 56, ["read at start", "task registry"], { size: 13, cls: "m", step: 22 }));
  parts.push(text(D.x + 16, FS + 112, "tasks and check_in look tasks up here", { size: 12.5, cls: "m" }));
  parts.push(vArrow(D.x + D.w / 2, BOTTOM, FS, "fs"));

  parts.push(rect(E.x, FS, E.w, FSH, "panel"));
  parts.push(text(E.x + 14, FS + 28, "Your projects", { size: 15, weight: 600 }));
  parts.push(lines(E.x + 14, FS + 54, ["Agents read and edit", "code in the project", "folder, or in its", "Orca worktree."], { size: 13, step: 18 }));
  parts.push(vArrow(E.x + E.w / 2, BOTTOM, FS, "fs"));

  // Legend
  const LX = 28, LY = 520;
  parts.push('<line x1="' + LX + '" y1="' + LY + '" x2="' + (LX + 34) + '" y2="' + LY + '" class="requestLine"/>');
  parts.push(text(LX + 44, LY + 5, "request", { size: 13 }));
  parts.push('<line x1="' + LX + '" y1="' + (LY + 28) + '" x2="' + (LX + 34) + '" y2="' + (LY + 28) + '" class="resultLine"/>');
  parts.push(text(LX + 44, LY + 33, "result", { size: 13 }));
  parts.push('<line x1="' + LX + '" y1="' + (LY + 56) + '" x2="' + (LX + 34) + '" y2="' + (LY + 56) + '" class="fsLine"/>');
  parts.push(text(LX + 44, LY + 61, "reads and writes files", { size: 13 }));
  const lg = chip(LX, LY + 78, "confirmed", { cls: "gate", tcls: "gateText", size: 12 });
  parts.push(lg.svg + text(LX + lg.w + 10, LY + 95, "asks you first", { size: 13 }));

  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H +
    '" role="img" aria-labelledby="title desc">' +
    '<title id="title">earpiece data flow</title>' +
    '<desc id="desc">You speak to a voice assistant app on your phone or computer. It calls a tool, an MCP host on your computer such as Claude Desktop passes it to Earpiece over MCP stdio, ' +
    "and Earpiece runs its adapters: Orca, tmux, Claude Code, Codex or one you add. Output returns the same way and the assistant says it back to you.</desc>" +
    style + parts.join("") + "</svg>\n";
}

for (const [name, palette] of Object.entries(palettes)) {
  writeFileSync(join(HERE, "cover-" + name + ".svg"), render(palette));
}
