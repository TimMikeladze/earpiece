import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { executableFixture, root } from "./bridge-client.js";

const node = spawnSync("node", ["-p", "process.execPath"], { encoding: "utf8" }).stdout.trim();

function sandbox() {
  const home = mkdtempSync(join(tmpdir(), "ab-setup-"));
  const bin = join(home, "bin");
  mkdirSync(bin);
  mkdirSync(join(home, ".claude"));
  return { home, bin };
}

function runSetup(home: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  return spawnSync(node, [join(root, "dist", "cli.js"), "setup", ...args], {
    encoding: "utf8",
    timeout: 20_000,
    env: {
      HOME: home, PATH: `${join(home, "bin")}:/usr/bin:/bin`, XDG_CONFIG_HOME: undefined, XDG_STATE_HOME: undefined,
      EARPIECE_HOME: undefined, EARPIECE_MENU_BAR_APP: join(home, "missing", "Earpiece.app"), EARPIECE_APP_MANIFEST: join(home, "missing", "app.json"), ...env,
    },
  });
}

const desktopDir = (home: string) => process.platform === "darwin"
  ? join(home, "Library", "Application Support", "Claude")
  : join(home, ".config", "Claude");
const desktopConfig = (home: string) => join(desktopDir(home), "claude_desktop_config.json");

test("copies the app out of the package and registers a server that starts under a bare environment", () => {
  const { home } = sandbox();
  try {
    const result = runSetup(home, ["--no-install"], { EARPIECE_INSTALL_MODE: "copy", PATH: `${process.env.PATH}` });
    expect(result.status).toBe(0);
    const app = join(home, ".earpiece", "app");
    expect(readdirSync(app).sort()).toEqual(["README.md", "config.example.yaml", "config.schema.json", "dist", "node_modules", "package.json", "skills"]);
    expect(existsSync(join(app, "dist", "test"))).toBe(false);
    expect(readFileSync(join(home, ".earpiece", "config.yaml"), "utf8"))
      .toStartWith(`# yaml-language-server: $schema=file://${app}/config.schema.json\n`);

    const { command, args, env } = JSON.parse(readFileSync(desktopConfig(home), "utf8")).mcpServers["earpiece"];
    expect(args).toEqual([join(app, "dist", "server.js")]);
    const probe = spawnSync(command, args, {
      env: { HOME: home, PATH: "/usr/bin:/bin", ...env },
      input: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n',
      encoding: "utf8",
    });
    expect(JSON.parse(probe.stdout).result.tools.map(({ name }: { name: string }) => name)).toContain("check_in");
    expect(readFileSync(join(home, ".claude", "skills", "earpiece", "SKILL.md"), "utf8")).toContain("name: earpiece");

    // A second run changes nothing and writes no new backup.
    const backups = () => readdirSync(desktopDir(home)).length;
    const before = backups();
    expect(runSetup(home, ["--no-install"], { EARPIECE_INSTALL_MODE: "copy", PATH: `${process.env.PATH}` }).status).toBe(0);
    expect(backups()).toBe(before);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 30_000);

test("migrates an agent-bridge install: Desktop entry, config, task registry and skill link", () => {
  const { home } = sandbox();
  try {
    const oldConfig = join(home, ".config", "agent-bridge", "config.yaml");
    mkdirSync(dirname(oldConfig), { recursive: true });
    writeFileSync(oldConfig, "projectsRoot: ~/code\n");
    mkdirSync(join(home, ".local", "state", "agent-bridge"), { recursive: true });
    writeFileSync(join(home, ".local", "state", "agent-bridge", "tasks.yaml"), "tasks: []\n");
    mkdirSync(dirname(desktopConfig(home)), { recursive: true });
    writeFileSync(desktopConfig(home), JSON.stringify({ mcpServers: {
      "agent-bridge": { command: "node", args: ["/old/server.js"], env: { AGENT_BRIDGE_CONFIG: oldConfig } },
      other: { command: "x" },
    } }));
    mkdirSync(join(home, ".claude", "skills"));
    symlinkSync("/old/skills/agent-bridge", join(home, ".claude", "skills", "agent-bridge"));

    expect(runSetup(home, ["--no-install"], { PATH: `${process.env.PATH}` }).status).toBe(0);

    const servers = JSON.parse(readFileSync(desktopConfig(home), "utf8")).mcpServers;
    expect(Object.keys(servers).sort()).toEqual(["earpiece", "other"]);
    // The old entry pointed at the old default path, so setup moves it to the new default.
    const newConfig = join(home, ".earpiece", "config.yaml");
    expect(servers["earpiece"].env).toEqual({ EARPIECE_CONFIG: newConfig });
    expect(readFileSync(newConfig, "utf8")).toContain("projectsRoot: ~/code");
    expect(readFileSync(join(home, ".earpiece", "tasks.yaml"), "utf8")).toBe("tasks: []\n");
    expect(existsSync(join(home, ".claude", "skills", "agent-bridge"))).toBe(false);
    expect(lstatSync(join(home, ".claude", "skills", "earpiece")).isSymbolicLink()).toBe(true);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 30_000);

test("migrates an agentic-voice-relay install and prefers its files over agent-bridge ones", () => {
  const { home } = sandbox();
  try {
    const relay = join(home, ".agentic-voice-relay");
    mkdirSync(relay, { recursive: true });
    writeFileSync(join(relay, "config.yaml"), "projectsRoot: ~/relay\n");
    writeFileSync(join(relay, "tasks.yaml"), "tasks: []\n");
    const bridgeConfig = join(home, ".config", "agent-bridge", "config.yaml");
    mkdirSync(dirname(bridgeConfig), { recursive: true });
    writeFileSync(bridgeConfig, "projectsRoot: ~/bridge\n");
    mkdirSync(dirname(desktopConfig(home)), { recursive: true });
    writeFileSync(desktopConfig(home), JSON.stringify({ mcpServers: {
      "agentic-voice-relay": { command: "node", args: ["/old/server.js"], env: { AGENTIC_VOICE_RELAY_CONFIG: join(relay, "config.yaml"), CUSTOM: "keep" } },
    } }));
    mkdirSync(join(home, ".claude", "skills"));
    symlinkSync("/old/skills/agentic-voice-relay", join(home, ".claude", "skills", "agentic-voice-relay"));

    expect(runSetup(home, ["--no-install"], { PATH: `${process.env.PATH}` }).status).toBe(0);

    const servers = JSON.parse(readFileSync(desktopConfig(home), "utf8")).mcpServers;
    expect(Object.keys(servers)).toEqual(["earpiece"]);
    const newConfig = join(home, ".earpiece", "config.yaml");
    expect(servers.earpiece.env).toEqual({ EARPIECE_CONFIG: newConfig, CUSTOM: "keep" });
    expect(readFileSync(newConfig, "utf8")).toContain("projectsRoot: ~/relay");
    expect(readFileSync(join(home, ".earpiece", "tasks.yaml"), "utf8")).toBe("tasks: []\n");
    expect(existsSync(join(home, ".claude", "skills", "agentic-voice-relay"))).toBe(false);
    expect(existsSync(join(relay, "config.yaml"))).toBe(true);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 30_000);

test("copies the default agent-bridge config to the new path", () => {
  const { home } = sandbox();
  try {
    const oldConfig = join(home, ".config", "agent-bridge", "config.yaml");
    mkdirSync(dirname(oldConfig), { recursive: true });
    writeFileSync(oldConfig, "projectsRoot: ~/code\n");
    expect(runSetup(home, ["--no-install"], { PATH: `${process.env.PATH}` }).status).toBe(0);
    expect(readFileSync(join(home, ".earpiece", "config.yaml"), "utf8")).toContain("projectsRoot: ~/code");
    expect(existsSync(oldConfig)).toBe(true);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 30_000);

test.skipIf(process.platform !== "darwin")("--yes installs missing tools with Homebrew and adds the starter command", () => {
  const { home, bin } = sandbox();
  try {
    const log = join(home, "brew.log");
    writeFileSync(join(bin, "brew"), `#!/bin/sh\necho "$@" >> ${log}\n`);
    chmodSync(join(bin, "brew"), 0o755);
    const result = runSetup(home, ["--yes"]);
    expect(result.status).toBe(0);
    const calls = readFileSync(log, "utf8");
    expect(calls).toContain("install tmux\n");
    expect(calls).toContain("install --cask claude-code\n");
    expect(calls).toContain("install --cask codex\n");
    expect(readFileSync(join(home, ".earpiece", "config.yaml"), "utf8")).toContain("standup:");

    const declined = runSetup(home, ["--no-install"]);
    expect(declined.stdout).toContain("Install with: brew install tmux");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 30_000);

test("finds Claude Desktop's config under Application Support on macOS and XDG config elsewhere", async () => {
  const { desktopConfigPath } = await import(join(root, "dist", "setup.js"));
  const home = process.env.HOME!;
  const xdg = process.env.XDG_CONFIG_HOME;
  try {
    delete process.env.XDG_CONFIG_HOME;
    expect(desktopConfigPath("darwin")).toBe(join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json"));
    expect(desktopConfigPath("linux")).toBe(join(home, ".config", "Claude", "claude_desktop_config.json"));
    process.env.XDG_CONFIG_HOME = "/xdg";
    expect(desktopConfigPath("linux")).toBe("/xdg/Claude/claude_desktop_config.json");
  } finally {
    if (xdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = xdg;
  }
});

test.skipIf(process.platform === "darwin")("off macOS, reports missing tools without offering Homebrew", () => {
  const { home } = sandbox();
  try {
    const result = runSetup(home, ["--yes"]);
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain("Claude Desktop  ");
    expect(result.stdout).toContain("Install it with your package manager.");
    expect(result.stdout).not.toContain("brew");
    expect(existsSync(desktopConfig(home))).toBe(true);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}, 30_000);

test("Freefall needs explicit opt-in and keeps a single Earpiece registration", () => {
  const { home, bin } = sandbox();
  try {
    const cli = join(bin, "freefall");
    const path = join(home, ".earpiece", "config.yaml");
    const missing = runSetup(home, ["--no-install", "--freefall"]);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("Freefall CLI missing");
    expect(existsSync(path)).toBe(false);
    const log = join(home, "calls.jsonl");
    symlinkSync(node, join(bin, "node"));
    symlinkSync(executableFixture("fake-freefall", bin), cli);
    expect(runSetup(home, ["--no-install", "--yes"]).status).toBe(0);
    expect(readFileSync(path, "utf8")).not.toContain("freefall");
    expect(runSetup(home, ["--no-install", "--freefall"], { FREEFALL_TEST_LOG: log }).status).toBe(0);
    expect(readFileSync(log, "utf8")).toContain("tools/list");
    expect(readFileSync(log, "utf8")).not.toContain("tools/call");
    const saved = readFileSync(path, "utf8");
    expect(saved).toContain("freefall: true");
    expect(saved).toContain("freefall: " + cli);
    expect(Object.keys(JSON.parse(readFileSync(desktopConfig(home), "utf8")).mcpServers)).toEqual(["earpiece"]);
    expect(runSetup(home, ["--no-install"]).status).toBe(0);
    expect(readFileSync(path, "utf8")).toBe(saved);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
