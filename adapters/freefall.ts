import * as z from "zod";
import { getBridgeConfig } from "../config.js";
import type { ToolResult } from "../mcp-client.js";
import { freefallMode } from "../state.js";
import { trackTask } from "../task-recording.js";
import type { Adapter, AdapterContext } from "./_types.js";

const task = z.object({
  task_id: z.int().positive(),
  title: z.string(),
  state: z.string(),
  notes: z.array(z.string()).default([]),
  outcome: z.enum(["needs_input", "completed", "stopped"]).nullish(),
});
const text = z.string().trim().min(1);

// FastMCP wraps list results in { result: [...] } and returns dicts directly.
function data(reply: ToolResult): unknown {
  const value = reply.structuredContent;
  if (value) return Object.hasOwn(value, "result") ? value.result : value;
  const rows = reply.content.filter(block => block.type === "text").map(block => JSON.parse(block.text));
  return rows.length === 1 ? rows[0] : rows;
}

export async function freefallTasks(ctx: AdapterContext) {
  const rows = data(await ctx.mcp("freefall", ["mcp"], "freefall_tasks", {}, 5000));
  return z.array(task).parse(Array.isArray(rows) ? rows : [rows]);
}

export default {
  name: "freefall", label: "Freefall", bin: "freefall",
  enabled: getBridgeConfig().freefall,
  actions: {
    observe: {
      description: "Return the current screen JPEG and metadata to the assistant. Only for an explicit screen request.",
      readOnly: true,
      run: ctx => ctx.mcp("freefall", ["mcp"], "freefall_observe"),
    },
    decide: {
      description: "Ask the configured Freefall decision model a yes/no question about the screen, choose among options or score it. Only for an explicit screen request.",
      readOnly: true,
      params: {
        question: { type: "string", description: "Question about the visible screen." },
        options: { type: "array", items: { type: "string" }, description: "For a choice, at least two distinct answers." },
        levels: { type: "integer", description: "For a score, number of levels from 2 to 10. Omit options." },
      },
      required: ["question"],
      async run(ctx, args) {
        const instructions = text.parse(args.question);
        const options = z.array(text).min(2).optional().parse(args.options);
        const levels = z.int().min(2).max(10).optional().parse(args.levels);
        if (options && (levels || new Set(options).size !== options.length)) {
          throw new Error("Use distinct options or a score level count, never both.");
        }
        const kind = options ? "choice" : levels ? "score" : "predicate";
        const questions = [{ name: "screen", kind, instructions, options, levels }];
        const answer = data(await ctx.mcp("freefall", ["mcp"], "freefall_decide", { questions }));
        return JSON.stringify(answer);
      },
    },
    start_task: {
      description: "Start a GUI task after approval of the exact prompt and mode. Defaults to dry-run. Background and Drive act on the desktop. Check the returned task_id with freefall_status.",
      needsApproval: true,
      params: {
        prompt: { type: "string", description: "What to do, including the target app." },
        mode: { type: "string", enum: freefallMode.options, default: "dry-run", description: "Dry-run previews, guide explains, background and drive act through the app." },
        name: { type: "string", description: "Short task name for check_in." },
        project: { type: "string", description: "Optional project label. Defaults to desktop." },
      },
      required: ["prompt"],
      async run(ctx, args) {
        const prompt = text.parse(args.prompt);
        const selected = freefallMode.parse(args.mode ?? "dry-run");
        const name = text.optional().parse(args.name) ?? prompt;
        const project = text.optional().parse(args.project) ?? "desktop";
        try {
          const receipt = task.parse(data(await ctx.mcp("freefall", ["mcp"], "freefall_run_task", {
            text: prompt, mode: selected,
          })));
          return trackTask({
            name, project, worktreePath: "", app: "freefall", agent: "freefall", prompt,
            session: { transport: "freefall", taskId: receipt.task_id, mode: selected },
          }, JSON.stringify({ ...receipt, mode: selected }));
        } catch (error) {
          throw new Error(`${error instanceof Error ? error.message : error}. Check freefall_status before retrying.`);
        }
      },
    },
    status: {
      description: "Get notes and outcome by numeric Freefall task ID. Omit id for all tasks in this Freefall session, including tasks started outside Earpiece.",
      readOnly: true,
      params: { id: { type: "integer", description: "task_id from freefall_start_task." } },
      async run(ctx, args) {
        if (args.id === undefined) return JSON.stringify(await freefallTasks(ctx));
        const id = z.int().positive().parse(args.id);
        const current = task.parse(data(await ctx.mcp("freefall", ["mcp"], "freefall_task_status", { id })));
        if (current.task_id !== id) throw new Error("Freefall returned a different task.");
        return JSON.stringify(current);
      },
    },
    stop: {
      description: "Stop Freefall's current task and cancel pending commands across the connected session, including work started outside Earpiece. Cannot target an individual task.",
      needsApproval: true,
      async run(ctx) {
        return JSON.stringify(data(await ctx.mcp("freefall", ["mcp"], "freefall_stop")));
      },
    },
  },
} satisfies Adapter;
