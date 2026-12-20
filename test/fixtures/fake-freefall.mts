#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

if (process.argv.slice(2).join(" ") !== "mcp") process.exit(2);
let ready = false;
const log = process.env.FREEFALL_TEST_LOG;
const task = {
  task_id: 3_001_000_000_001, title: "Inspect preview", state: "done",
  notes: ["Preview open", "Which tab?"], outcome: "needs_input",
};
const lines = createInterface({ input: process.stdin });
lines.on("line", line => {
  const { id, method, params } = JSON.parse(line);
  const reply = (result: object) => console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
  if (log) appendFileSync(log, line + "\n");
  if (method === "initialize") {
    return reply({ protocolVersion: params.protocolVersion, capabilities: { tools: {} } });
  }
  if (method === "notifications/initialized") {
    ready = true;
    return;
  }
  if (!ready) process.exit(3);
  if (method === "tools/list") {
    const tools = ["observe", "decide", "run_task", "tasks", "task_status", "stop"];
    return reply({ tools: tools.map(tool => ({ name: "freefall_" + tool })) });
  }
  if (method !== "tools/call") process.exit(3);
  const args = params.arguments;
  const send = (value: object) => reply({ content: [], structuredContent: value });
  switch (params.name) {
    case "freefall_observe":
      return reply({ content: [
        { type: "text", text: "screen" },
        { type: "image", mimeType: "image/jpeg", data: "abcd".repeat(6000) },
      ] });
    case "freefall_decide":
      return send({ result: args.questions });
    case "freefall_run_task":
      if (args.text === "disconnect") process.exit(1);
      if (args.text === "refuse") return reply({ isError: true, content: [{ type: "text", text: "Drive needs consent" }] });
      return send({ ...task, state: "active", outcome: null, title: args.text });
    case "freefall_tasks":
      return send({ result: process.env.FREEFALL_TEST_EMPTY ? [] : [task] });
    case "freefall_task_status":
      return setTimeout(() => send({ ...task, task_id: args.id }), args.id === 1 ? 30 : 0);
    case "freefall_stop":
      return send({ stopped: true });
    default:
      process.exit(4);
  }
});
