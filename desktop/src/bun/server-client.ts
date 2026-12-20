// The app's own copy of `earpiece serve`, used only for read-only calls:
// tools/list, tasks and bridge_adapters. Its journal is off, so the away
// report only shows calls from Claude Desktop.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { parse } from "yaml";
import type { LiveTask, ToolInfo } from "../shared/types";
import type { Registration } from "./earpiece";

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

	constructor(private registration: Registration) {}

	private start(): Promise<void> {
		if (this.ready) return this.ready;
		const child = spawn(this.registration.command, [this.registration.serverPath], {
			env: { ...process.env, ...this.registration.env, EARPIECE_ACTIVITY_FILE: "off" },
			stdio: ["pipe", "pipe", "pipe"],
		});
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
		child.on("exit", () => {
			for (const pending of this.pending.values()) {
				clearTimeout(pending.timer);
				pending.reject(new Error("Earpiece server exited."));
			}
			this.pending.clear();
			this.child = null;
			this.ready = null;
		});
		this.ready = this.request("initialize", { protocolVersion: "2025-06-18" }).then(() => undefined);
		return this.ready;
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
		const result = (await this.request("tools/list", {})) as {
			tools: { name: string; description: string; inputSchema: { properties: Record<string, unknown>; required?: string[] } }[];
		};
		return result.tools.map((tool) => ({
			name: tool.name,
			description: tool.description.replace(/^\[(read-only|needs user approval)\] /, ""),
			readOnly: tool.description.startsWith("[read-only]"),
			needsApproval: tool.description.startsWith("[needs user approval]"),
			params: Object.keys(tool.inputSchema.properties).filter((key) => key !== "confirmed"),
			required: (tool.inputSchema.required ?? []).filter((key) => key !== "confirmed"),
		}));
	}

	async tasks(): Promise<LiveTask[]> {
		return parseTasks(await this.call("tasks"));
	}

	async adapters(): Promise<{ name: string; label: string; bin: string; actions: string[] }[]> {
		const parsed = parse(await this.call("bridge_adapters")) as { adapter: string; label?: string; bin: string; actions: string[] }[] | null;
		return (parsed ?? []).map((entry) => ({ name: entry.adapter, label: entry.label ?? entry.adapter, bin: entry.bin, actions: entry.actions }));
	}

	stop() {
		this.child?.kill();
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
