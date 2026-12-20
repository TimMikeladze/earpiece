import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse, stringify } from "yaml";
import { call, exchange, executableFixture, listTools, rpc } from "./bridge-client.js";

let directory: string;
let env: NodeJS.ProcessEnv;
let log: string;
const requests = () => readFileSync(log, "utf8").trim().split("\n").map(line => JSON.parse(line));
const tools = async (settings: NodeJS.ProcessEnv) =>
  (await listTools(settings)).tools.map(tool => tool.name).filter(name => name.startsWith("freefall_"));

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "earpiece-freefall-"));
  log = join(directory, "calls.jsonl");
  executableFixture("fake-freefall", directory);
  writeFileSync(join(directory, "config.yaml"), stringify({
    freefall: true, binaries: { freefall: "./fake-freefall.mjs" },
    commands: {
      preview: { description: "Inspect preview", tool: "freefall_start_task", args: { prompt: "Inspect preview" } },
      screen: { description: "Explain the dialog", tool: "freefall_observe", prompt: "Explain the dialog." },
    },
  }));
  env = { EARPIECE_HOME: directory, FREEFALL_TEST_LOG: log };
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

test("Freefall is opt-in and discovery, invalid input and missing approval never start a child", async () => {
  expect(await tools({ EARPIECE_HOME: join(directory, "empty") })).toEqual([]);
  expect((await tools(env)).sort()).toEqual([
    "freefall_decide", "freefall_observe", "freefall_start_task", "freefall_status", "freefall_stop",
  ]);
  expect((await rpc<{ instructions: string }>("initialize", {}, env)).instructions).toContain("GUI tasks");
  expect(await call("preview", {}, env)).toStartWith("Not run");
  expect(await call("freefall_stop", { confirmed: false }, env)).toStartWith("Not run");
  expect(await call("freefall_start_task", { prompt: "test", mode: "live", confirmed: true }, env)).toStartWith("Error");
  expect(await call("freefall_decide", { question: "which?", options: ["a", "b"], levels: 2 }, env)).toStartWith("Error");
  expect(existsSync(log)).toBe(false);
});

test("voice commands preserve screenshot blocks and choices reach Freefall", async () => {
  const result = await rpc<{ content: object[] }>("tools/call", { name: "screen" }, env);
  expect(result.content).toEqual([
    { type: "text", text: "screen" },
    { type: "image", mimeType: "image/jpeg", data: "abcd".repeat(6000) },
    { type: "text", text: "Explain the dialog." },
  ]);
  const options = ["Preview", "Console"];
  expect(JSON.parse(await call("freefall_decide", { question: "Which tab?", options }, env)))
    .toEqual([{ name: "screen", instructions: "Which tab?", options, kind: "choice" }]);
});

test("tracks dry runs and needs_input, retains unavailable tasks and never restarts them", async () => {
  const receipt = JSON.parse(await call("preview", { confirmed: true }, env));
  expect(requests().at(-1).params.arguments).toEqual({ mode: "dry-run", text: "Inspect preview" });
  const [entry] = parse(await call("tasks", {}, env));
  expect(entry).toMatchObject({
    app: "freefall", status: "waiting on you", outcome: "needs_input",
    session: { transport: "freefall", taskId: receipt.task_id, mode: "dry-run" },
  });
  const check = parse(await call("check_in", { target: "freefall:" + receipt.task_id, lines: 1 }, env));
  expect(check.output).toEqual(["Which tab?"]);
  expect(parse(await call("tasks", {}, { ...env, FREEFALL_TEST_EMPTY: "1" }))[0].status).toBe("unavailable");
  writeFileSync(join(directory, "config.yaml"), "freefall: false\n");
  const count = requests().length;
  expect(parse(await call("check_in", { target: entry.id }, env)).status).toBe("unavailable");
  expect(requests()).toHaveLength(count);
  expect(requests().filter(r => r.params?.name === "freefall_run_task")).toHaveLength(1);
});

test("concurrent calls share one session, correlate replies and shut down on EOF", async () => {
  const input = [1, 2].map(id => JSON.stringify({
    jsonrpc: "2.0", id, method: "tools/call", params: { name: "freefall_status", arguments: { id } },
  })).join("\n");
  const replies = await exchange<{ content: { text: string }[] }>(input, env);
  expect(requests().map(r => r.method)).toEqual(["initialize", "notifications/initialized", "tools/call", "tools/call"]);
  expect(replies).toHaveLength(2);
  for (const reply of replies) expect(JSON.parse(reply.result!.content[0].text).task_id).toBe(reply.id);
  expect(JSON.parse(await call("freefall_stop", { confirmed: true }, env))).toEqual({ stopped: true });
});

test("failed and interrupted starts are never recorded or automatically replayed", async () => {
  for (const prompt of ["refuse", "disconnect"]) {
    const result = await rpc<{ isError: boolean; content: { text: string }[] }>("tools/call", {
      name: "freefall_start_task", arguments: { prompt, mode: "drive", confirmed: true },
    }, env);
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain(prompt === "refuse" ? "Drive needs consent" : "disconnected");
  }
  expect(requests().filter(r => r.params?.name === "freefall_run_task")).toHaveLength(2);
  expect(existsSync(join(directory, "tasks.yaml"))).toBe(false);
});

test("a reused standalone ID cannot give an old task the next session's result", async () => {
  await call("freefall_start_task", { prompt: "First request", confirmed: true }, env);
  const { task_id } = JSON.parse(await call("preview", { confirmed: true }, env));
  const [old, current] = parse(await call("tasks", {}, env));
  expect(old.status).toBe("unavailable");
  expect(current.status).toBe("waiting on you");
  expect(parse(await call("check_in", { target: "First request" }, env)).status).toBe("unavailable");
  expect(parse(await call("check_in", { target: "freefall:" + task_id }, env)).id).toBe(current.id);
});
