import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stringify } from "yaml";
import { ACTIVITY_ROTATE_BYTES, recordActivity, rotatedPath, type ActivityEntry } from "../activity.js";
import { exchange, executableFixture } from "./bridge-client.js";

let directory: string;
let env: NodeJS.ProcessEnv;

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "ab-activity-"));
  const config = join(directory, "config.yaml");
  writeFileSync(config, stringify({
    commands: { standup: { description: "Summarize running tasks.", prompt: "Call tasks." } },
  }));
  env = {
    ORCA_BIN: executableFixture("fake-orca", directory),
    EARPIECE_HOME: directory,
    EARPIECE_CONFIG: config,
    EARPIECE_ACTIVITY_FILE: undefined,
  };
});
afterAll(() => {
  if (directory) rmSync(directory, { recursive: true, force: true });
});

function readJournal(file: string): ActivityEntry[] {
  return readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line));
}

function calls(...list: [string, object?][]) {
  return list.map(([name, args], index) => JSON.stringify({
    jsonrpc: "2.0", id: index + 1, method: "tools/call", params: { name, arguments: args },
  })).join("\n");
}

test("records each tool call with its outcome", async () => {
  const file = join(directory, "activity.jsonl");
  await exchange(calls(
    ["standup"],
    ["orca_close_tab", { worktree: "my-app", terminal: "t1" }],
    ["orca_status", { unknown: true }],
    ["no_such_tool"],
    ["orca_send", { worktree: "my-app", terminal: "t1", text: "x".repeat(500) }],
  ), env);

  const entries = readJournal(file);
  const byTool = Object.fromEntries(entries.map((entry) => [entry.tool, entry]));
  expect(byTool.standup).toMatchObject({ outcome: "ok", adapter: "command", readOnly: true, result: "Call tasks." });
  expect(byTool.orca_close_tab).toMatchObject({ outcome: "refused", needsApproval: true, confirmed: null });
  expect(byTool.orca_status).toMatchObject({ outcome: "invalid", result: "Unknown argument: unknown" });
  expect(byTool.no_such_tool).toMatchObject({ outcome: "invalid", adapter: null });
  expect(byTool.orca_send.args.text).toHaveLength(200);
  expect(statSync(file).mode & 0o777).toBe(0o600);
});

test("EARPIECE_ACTIVITY_FILE=off writes nothing", async () => {
  const home = mkdtempSync(join(directory, "off-"));
  await exchange(calls(["standup"]), { ...env, EARPIECE_HOME: home, EARPIECE_ACTIVITY_FILE: "off" });
  expect(existsSync(join(home, "activity.jsonl"))).toBe(false);
});

test("rotates the journal past the size limit", async () => {
  const file = join(directory, "rotate", "activity.jsonl");
  const entry: ActivityEntry = {
    at: new Date().toISOString(), pid: 1, tool: "tasks", adapter: "bridge", readOnly: true, needsApproval: false,
    confirmed: null, args: {}, outcome: "ok", ms: 1, images: 0, result: "",
  };
  await recordActivity(file, entry);
  writeFileSync(file, "x".repeat(ACTIVITY_ROTATE_BYTES));
  await recordActivity(file, entry);
  expect(statSync(rotatedPath(file)).size).toBe(ACTIVITY_ROTATE_BYTES);
  expect(readJournal(file)).toHaveLength(1);
});
