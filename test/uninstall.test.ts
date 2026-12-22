import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { root } from "./bridge-client.js";

let home: string;
const at = (...path: string[]) => join(home, ...path);
const write = (path: string, text: string, mode?: number) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, { mode });
};
const desktop = () => process.platform === "darwin"
  ? at("Library", "Application Support", "Claude", "claude_desktop_config.json")
  : at(".config", "Claude", "claude_desktop_config.json");

// No TTY, so prompts are never asked.
const uninstall = (...args: string[]) => spawnSync("node", [join(root, "dist", "cli.js"), "uninstall", ...args], {
  encoding: "utf8",
  env: { HOME: home, EARPIECE_APPLICATIONS: at("SystemApplications"), PATH: `${at("bin")}:${dirname(spawnSync("which", ["node"], { encoding: "utf8" }).stdout.trim())}:/usr/bin:/bin` },
});

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "ab-uninstall-"));
  write(desktop(), JSON.stringify({ theme: "dark", mcpServers: { other: { command: "x" }, earpiece: { command: "node", args: ["server.js"] } } }));
  write(at(".earpiece", "config.yaml"), "defaultAgent: claude\n");
  write(at(".earpiece", "activity.jsonl"), "");
  write(at(".earpiece", "app", "package.json"), "{}");
  write(at(".earpiece", "app", "skills", "earpiece", "SKILL.md"), "");
  mkdirSync(at(".claude", "skills"), { recursive: true });
  symlinkSync(at(".earpiece", "app", "skills", "earpiece"), at(".claude", "skills", "earpiece"));
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

test("without a terminal or --yes it lists what would go and removes nothing", () => {
  const result = uninstall();
  expect(result.status).toBe(1);
  expect(result.stdout).toContain("Claude Desktop entry");
  expect(result.stdout).toContain("Nothing was removed. Run again with --yes, and --purge");
  expect(JSON.parse(readFileSync(desktop(), "utf8")).mcpServers.earpiece).toBeDefined();
  expect(existsSync(at(".earpiece", "app"))).toBe(true);
});

test("--yes removes the registration, skill and copy, and keeps settings and other servers", () => {
  const result = uninstall("--yes");
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  expect(JSON.parse(readFileSync(desktop(), "utf8"))).toEqual({ theme: "dark", mcpServers: { other: { command: "x" } } });
  expect(readdirSync(dirname(desktop())).filter((name) => name.includes(".bak."))).toHaveLength(1);
  expect(readdirSync(at(".claude", "skills"))).toEqual([]);
  expect(readdirSync(at(".earpiece")).sort()).toEqual(["activity.jsonl", "config.yaml"]);
  expect(result.stdout).toContain("Kept your settings in ~/.earpiece.");
  expect(uninstall("--yes").status).toBe(0);
});

test("--purge deletes Earpiece's own files and leaves anything else in the folder", () => {
  write(at(".earpiece", "notes.md"), "mine");
  expect(uninstall("--yes", "--purge").status).toBe(0);
  expect(readdirSync(at(".earpiece"))).toEqual(["notes.md"]);
  rmSync(at(".earpiece", "notes.md"));
  write(at(".earpiece", "config.yaml"), "");
  expect(uninstall("--yes", "--purge").status).toBe(0);
  expect(existsSync(at(".earpiece"))).toBe(false);
  expect(uninstall().stdout).toContain("Nothing to remove.");
});

test.skipIf(process.platform !== "darwin")("removes Earpiece.app by its bundle id, not its name", () => {
  const plist = (id: string) => `<plist><dict><key>CFBundleIdentifier</key>\n<string>${id}</string></dict></plist>`;
  write(at("Applications", "Earpiece.app", "Contents", "Info.plist"), plist("dev.earpiece.desktop"));
  write(at("SystemApplications", "Earpiece.app", "Contents", "Info.plist"), plist("com.example.other"));
  expect(uninstall("--yes").status).toBe(0);
  expect(existsSync(at("Applications", "Earpiece.app"))).toBe(false);
  expect(existsSync(at("SystemApplications", "Earpiece.app"))).toBe(true);
});

test("a skill folder that isn't setup's link stays", () => {
  rmSync(at(".claude", "skills", "earpiece"));
  write(at(".claude", "skills", "earpiece", "SKILL.md"), "mine");
  expect(uninstall("--yes").status).toBe(0);
  expect(readFileSync(at(".claude", "skills", "earpiece", "SKILL.md"), "utf8")).toBe("mine");
});

test("a Claude Desktop config it can't read stops it before anything is removed", () => {
  write(desktop(), "{");
  const result = uninstall("--yes");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Invalid Claude Desktop config");
  expect(existsSync(at(".earpiece", "app"))).toBe(true);
});

test("the Codex server goes through the codex CLI, or is left to the user without it", () => {
  write(at(".codex", "config.toml"), '[mcp_servers.earpiece]\ncommand = "npx"\n');
  expect(uninstall("--yes").stdout).toContain("Remove the earpiece server in Codex's settings (~/.codex/config.toml).");
  write(at("bin", "codex"), `#!/bin/sh\necho "$@" > "${at("codex-args")}"\n`, 0o755);
  expect(uninstall("--yes").status).toBe(0);
  expect(readFileSync(at("codex-args"), "utf8")).toBe("mcp remove earpiece\n");
});
