// The app's own copy of `earpiece serve`, used only for read-only calls:
// tools/list, tasks and bridge_adapters. Its journal is off, so the away
// report only shows calls from Claude Desktop.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { parse } from "yaml";
import type { AdapterInfo, LiveTask, ParamInfo, ToolInfo } from "../shared/types";
import type { Registration } from "./earpiece";
import { launchable } from "./system";

// The window waits on these, so they give up well before its own request limit.
const START_MS = 10_000;
// npx looks the package up, and downloads it the first time.
const NPX_START_MS = 25_000;

const READ_ONLY_TOOLS = new Set(["tasks", "bridge_adapters"]);

interface Pending {
	resolve(value: unknown): void;
	reject(error: Error): void;
	timer: ReturnType<typeof setTimeout>;
}

export class ServerClient {
	private child: ChildProcessWithoutNullStreams | null = null;
	private pending = new Map<number, Pending>();
	private nextId = 1;
	private ready: Promise<void> | null = null;
	private stopped = false;
	// The instructions text from initialize, as the assistant receives it.
	instructions: string | null = null;

	constructor(private registration: Registration) {}

	private start(): Promise<void> {
		this.ready ??= this.launch().catch((error) => {
			this.ready = null;
			throw error;
		});
		return this.ready;
	}

	private async launch(): Promise<void> {
		const { command, args, serverPath } = this.registration;
		const target = await launchable(command, { ...process.env, ...this.registration.env, EARPIECE_ACTIVITY_FILE: "off" });
		if (this.stopped) throw new Error("Earpiece server stopped.");
		const child = spawn(target.command, args, { env: target.env, stdio: ["pipe", "pipe", "pipe"] });
		this.child = child;
		createInterface({ input: child.stdout }).on("line", (line) => {
			let message: { id?: number; result?: unknown; error?: { message: string } };
			try {
				message = JSON.parse(line);
			} catch {
				return;
			}
			const pending = message.id === undefined ? undefined : this.pending.get(message.id);
			if (!pending) return;
			this.pending.delete(message.id!);
			clearTimeout(pending.timer);
			if (message.error) pending.reject(new Error(message.error.message));
			else pending.resolve(message.result);
		});
		child.stderr.resume();
		const ended = (reason: string) => {
			// A stopped child can exit after its replacement has started.
			if (this.child !== child) return;
			for (const pending of this.pending.values()) {
				clearTimeout(pending.timer);
				pending.reject(new Error(reason));
			}
			this.pending.clear();
			this.child = null;
			this.ready = null;
		};
		// Without these listeners a missing Node binary or a closed pipe ends the whole app.
		child.on("error", (error) => ended(`Earpiece server didn't start: ${error.message}`));
		child.stdin.on("error", () => ended("Earpiece server closed its input."));
		child.on("exit", () => ended("Earpiece server exited."));
		const result = await this.request("initialize", { protocolVersion: "2025-06-18" }, serverPath ? START_MS : NPX_START_MS);
		this.instructions = (result as { instructions?: string }).instructions ?? null;
	}

	private request(method: string, params: object, timeoutMs = 30_000): Promise<unknown> {
		const child = this.child;
		if (!child) return Promise.reject(new Error("Earpiece server isn't running."));
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(`${method} timed out`));
			}, timeoutMs);
			this.pending.set(id, { resolve, reject, timer });
			child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
		});
	}

	async call(name: string): Promise<string> {
		if (!READ_ONLY_TOOLS.has(name)) throw new Error(`The desktop app only calls read-only tools, not ${name}.`);
		await this.start();
		const result = (await this.request("tools/call", { name, arguments: {} })) as { content: { type: string; text?: string }[]; isError?: boolean };
		const text = result.content.map((block) => block.text ?? "").join("\n");
		if (result.isError) throw new Error(text);
		return text;
	}

	async tools(): Promise<ToolInfo[]> {
		await this.start();
		const result = (await this.request("tools/list", {}, START_MS)) as {
			tools: { name: string; description: string; inputSchema: { properties: Record<string, ParamInfo>; required?: string[] } }[];
		};
		return result.tools.map((tool) => ({
			name: tool.name,
			description: tool.description.replace(/^\[(read-only|needs user approval)\] /, ""),
			readOnly: tool.description.startsWith("[read-only]"),
			needsApproval: tool.description.startsWith("[needs user approval]"),
			params: Object.keys(tool.inputSchema.properties).filter((key) => key !== "confirmed"),
			required: (tool.inputSchema.required ?? []).filter((key) => key !== "confirmed"),
			info: Object.fromEntries(Object.entries(tool.inputSchema.properties).map(([key, { type, description, enum: values }]) => [key, { type, description, enum: values }])),
		}));
	}

	async tasks(): Promise<LiveTask[]> {
		return parseTasks(await this.call("tasks"));
	}

	async adapters(): Promise<Omit<AdapterInfo, "programs">[]> {
		const parsed = parse(await this.call("bridge_adapters")) as { adapter: string; label?: string; bin: string; actions: string[] }[] | null;
		return (parsed ?? []).map((entry) => ({ name: entry.adapter, label: entry.label ?? entry.adapter, bin: entry.bin, actions: entry.actions }));
	}

	stop() {
		this.stopped = true;
		this.child?.kill();
		for (const pending of this.pending.values()) {
			clearTimeout(pending.timer);
			pending.reject(new Error("Earpiece server stopped."));
		}
		this.pending.clear();
		this.child = null;
		this.ready = null;
	}
}

export function parseTasks(text: string): LiveTask[] {
	const parsed = parse(text) as LiveTask[] | null;
	return Array.isArray(parsed) ? parsed : [];
}

export const isWaiting = (task: LiveTask) => task.status === "waiting on you";
// Orca reports working; tmux and Freefall report running.
export const isRunning = (task: LiveTask) => ["working", "running"].includes(task.status);
