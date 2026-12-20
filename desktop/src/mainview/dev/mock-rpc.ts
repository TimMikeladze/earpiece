// Stand-in for ../rpc when the webview runs in a browser (`bun run preview:ui`).
// Same exports, canned data, saves kept in memory. `?state=on-call` opens the
// Status pane on call, `?state=problem` with a failing check, `?update=1` with
// an update available.
import { useEffect, useState } from "react";
import type { ActivityEntry, Check, EarpieceRPC, LiveTask, Report, SaveResult, SettingsData, Snapshot } from "../../shared/types";

type Requests = EarpieceRPC["bun"]["requests"];
type Api = { [K in keyof Requests]: (params: Requests[K]["params"]) => Promise<Requests[K]["response"]> };

const params = new URLSearchParams(location.search);
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const wait = <T,>(value: T, ms = 250) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

const entry = (minutes: number, tool: string, outcome: ActivityEntry["outcome"], args: Record<string, unknown> = {}, extra: Partial<ActivityEntry> = {}): ActivityEntry => ({
	at: minutesAgo(minutes), pid: 1, tool, adapter: tool.split("_")[0], readOnly: false, needsApproval: false, confirmed: null, args, outcome, ms: 800, images: 0, result: "ok", ...extra,
});

const journal: ActivityEntry[] = [
	entry(52, "tasks", "ok", {}, { readOnly: true, result: "3 tasks" }),
	entry(47, "orca_start_task", "ok", { project: "my-app", name: "checkout-500" }, { result: "Started checkout-500" }),
	entry(31, "freefall_observe", "ok", {}, { images: 1, result: "Browser showing the checkout page" }),
	entry(22, "orca_stop_agent", "refused", { task: "old-spike" }, { needsApproval: true, result: "needs approval" }),
	entry(18, "orca_stop_agent", "ok", { task: "old-spike" }, { needsApproval: true, confirmed: true, result: "Stopped" }),
	entry(9, "orca_send", "invalid", { task: "dashbord" }, { result: "No task named dashbord" }),
	entry(2, "check_in", "ok", { task: "checkout-500" }, { readOnly: true, result: "Waiting on you" }),
];

const tasks: LiveTask[] = [
	{ id: "t1", name: "checkout-500", app: "orca", project: "~/workspace/my-app", worktreePath: "/tmp/wt", agent: "claude", prompt: "Find why checkout returns 500", startedAt: minutesAgo(47), state: "waiting", status: "waiting on you", title: "Found it: the tax service times out. Proposed fix ready.", session: { transport: "orca", terminal: "a1" } },
	{ id: "t2", name: "dark-mode", app: "orca", project: "~/workspace/site", worktreePath: "/tmp/wt2", agent: "codex", prompt: "Build dark mode", startedAt: minutesAgo(40), state: "running", status: "working", session: { transport: "tmux", session: "dark-mode" } },
];

function checks(): Check[] {
	const problem = params.get("state") === "problem";
	return [
		{ id: "awake", label: "Mac stays awake", state: "ok", detail: "Claude Desktop holds an idle-sleep assertion." },
		{ id: "power", label: "Lid and power", state: "warn", detail: "On battery at 41%. Closing the lid sleeps this Mac." },
		{ id: "online", label: "Online", state: "ok", detail: "Network through en0." },
		problem
			? { id: "claude", label: "Claude Desktop", state: "fail", detail: "Not running. Earpiece only answers while it's open.", action: { id: "open-claude", label: "Open Claude Desktop" } }
			: { id: "claude", label: "Claude Desktop", state: "ok", detail: "Running since 9:12 AM." },
		{ id: "registered", label: "Earpiece registered", state: "ok", detail: "/Users/me/.earpiece/app/dist/cli.js" },
		{ id: "config", label: "Config valid", state: "ok", detail: "earpiece check passed. 31 tools." },
		{ id: "applied", label: "Config applied", state: "ok", detail: "Claude Desktop started after the last edit." },
		{ id: "last-call", label: "Phone reaches this Mac", state: "ok", detail: "Yes. Your phone last used Earpiece 2 min ago (check_in)." },
	];
}

let session = params.get("state") === "on-call" ? { id: "s-now", start: minutesAgo(54), end: null } : null;
let testLine: Snapshot["testLine"] = null;

function snapshot(): Snapshot {
	const list = checks();
	const failed = list.filter((check) => check.state === "fail").length;
	const warned = list.filter((check) => check.state === "warn").length;
	return {
		checks: list,
		summary: failed ? "A call won't get through." : warned ? "Ready, with one thing to check." : "Ready to go out.",
		ready: !failed,
		tray: failed ? "problem" : session ? "on-call" : "idle",
		session,
		live: [...journal].reverse(),
		waiting: 1,
		running: 1,
		lastCall: journal.at(-1)!.at,
		testLine,
		update: params.get("update") ? { latest: "0.2.0", server: "0.1.0", app: "0.1.0" } : null,
		checkedAt: new Date().toISOString(),
	};
}

const settings: SettingsData = {
	configPath: "/Users/me/.earpiece/config.yaml",
	commands: [
		{ name: "brief-me", description: "Spoken briefing across projects, most urgent first.", triggers: ["brief me", "where are we"], params: [], mode: "prompt", prompt: "Call tasks, then brief me in under six sentences, most urgent first: tasks waiting on me, red CI, PRs to review, what's still running.", tool: "", args: [] },
		{ name: "look-into", description: "Start an agent investigating a problem in a project.", triggers: ["look into <problem> in <project>"], params: [{ name: "problem", description: "The problem, in the user's words", optional: false }, { name: "project", description: "Orca project name", optional: false }, { name: "agent", description: "Agent ID", optional: true }], mode: "tool", prompt: "", tool: "orca_start_task", args: [{ key: "project", value: "{project}" }, { key: "prompt", value: "Look into {problem}. Find the cause and write up what you found." }, { key: "agent", value: "{agent}" }, { key: "name", value: "" }] },
		{ name: "standup", description: "Summarize every running task.", triggers: ["standup", "what's everyone doing"], params: [], mode: "prompt", prompt: "Call tasks, then check_in on anything waiting on me. One sentence per task.", tool: "", args: [] },
		{ name: "wrap-up", description: "Read finished tasks with PR links and ask which to stop.", triggers: ["wrap up"], params: [], mode: "prompt", prompt: "Call tasks. For each finished or idle task read one sentence with its PR link, then ask which sessions to stop.", tool: "", args: [] },
	],
	tools: [
		{ name: "tasks", description: "List every task Earpiece started.", readOnly: true, needsApproval: false, params: [], required: [] },
		{ name: "check_in", description: "Read a task's latest output.", readOnly: true, needsApproval: false, params: ["task"], required: ["task"] },
		{ name: "orca_start_task", description: "Create a worktree and start an agent in it.", readOnly: false, needsApproval: false, params: ["project", "name", "prompt", "agent"], required: ["project", "prompt"] },
		{ name: "orca_send", description: "Send a follow-up to a running agent.", readOnly: false, needsApproval: false, params: ["task", "text"], required: ["task", "text"] },
		{ name: "orca_stop_agent", description: "Stop an agent's terminal.", readOnly: false, needsApproval: true, params: ["task", "confirmed"], required: ["task"] },
		{ name: "orca_list_projects", description: "List Orca projects.", readOnly: true, needsApproval: false, params: [], required: [] },
		{ name: "tmux_start_task", description: "Start an agent in a tmux session.", readOnly: false, needsApproval: false, params: ["project", "prompt"], required: ["project", "prompt"] },
		{ name: "tmux_list", description: "List tmux sessions.", readOnly: true, needsApproval: false, params: [], required: [] },
		{ name: "freefall_observe", description: "Describe what's on screen.", readOnly: true, needsApproval: false, params: [], required: [] },
		{ name: "freefall_start_task", description: "Run a desktop task.", readOnly: false, needsApproval: true, params: ["prompt", "mode"], required: ["prompt"] },
	],
	adapters: [
		{ name: "orca", label: "Orca", bin: "/Applications/Orca.app/Contents/Resources/bin/orca", actions: ["start_task", "send", "stop_agent", "list_projects"] },
		{ name: "tmux", label: "tmux", bin: "/opt/homebrew/bin/tmux", actions: ["start_task", "list"] },
		{ name: "freefall", label: "Freefall", bin: "/usr/local/bin/freefall", actions: ["observe", "start_task"] },
		{ name: "command", label: "Voice commands", bin: "", actions: [] },
	],
	freefall: false,
	projects: [
		{ key: "my-app", defaultAgent: "claude", launchCommand: "claude-work", worktreeRoot: "~/workspace/my-app-wt-<name>" },
		{ key: "site", defaultAgent: "codex", launchCommand: "", worktreeRoot: "" },
	],
	instructions: 'Keep spoken replies to one sentence.\n"The dashboard" means the my-app project.',
	instructionsMode: "append",
	awayMinutes: 5,
	launchAtLogin: false,
	showIn: "menu-bar",
	error: params.get("error") ? "Invalid YAML in config.yaml: bad indentation of a mapping entry at line 14" : null,
};

const ok = (message = "Saved to config.yaml. earpiece check passed. 31 tools."): SaveResult => ({ ok: true, message, restartNeeded: true });

function report(): Report {
	const start = session?.start ?? minutesAgo(54);
	return {
		session: session ?? { id: "s1", start, end: minutesAgo(1) },
		calls: journal.length,
		waiting: [tasks[0]],
		started: tasks,
		approved: [{ at: journal[4].at, title: "Stop agent old-spike", detail: "orca_stop_agent · confirmed by voice" }],
		screen: [{ at: journal[2].at, title: "Read the screen", detail: "freefall_observe" }],
		notRun: [
			{ at: journal[3].at, title: "Stop agent old-spike waited for approval", detail: "orca_stop_agent · no confirmed: true, nothing ran" },
			{ at: journal[5].at, title: "Send dashbord refused", detail: "orca_send · No task named dashbord" },
		],
		all: journal,
	};
}

export const api: Api = {
	snapshot: async () => wait(snapshot(), 120),
	runAction: async ({ id }) => wait({ ok: true, message: `Ran ${id}.` }),
	goOut: async () => {
		session = { id: "s-now", start: new Date().toISOString(), end: null };
		return wait(snapshot());
	},
	comeBack: async () => {
		session = null;
		return wait(snapshot());
	},
	startTestLine: async () => {
		testLine = { since: new Date().toISOString(), heard: null };
		return wait(snapshot());
	},
	sessions: async () => wait([
		{ session: { id: "s1", start: minutesAgo(54), end: minutesAgo(1) }, calls: journal.length },
		{ session: { id: "s0", start: minutesAgo(60 * 26), end: minutesAgo(60 * 24) }, calls: 3 },
	]),
	report: async ({ id }) => wait(id === "s0" ? { ...report(), session: { id: "s0", start: minutesAgo(60 * 26), end: minutesAgo(60 * 24) }, calls: 0, waiting: [], started: [], approved: [], screen: [], notRun: [], all: [] } : report(), 400),
	openTask: async () => wait({ ok: true, message: "Opened in Orca." }),
	openView: async ({ view }) => void (location.hash = view),
	settings: async () => wait(structuredClone(settings)),
	saveCommand: async ({ original, form }) => {
		if (form.prompt.includes("FAIL")) return wait({ ok: false, error: "commands.x.prompt: placeholder {FAIL} isn't declared in params" } as SaveResult, 600);
		const index = settings.commands.findIndex((command) => command.name === original);
		if (index >= 0) settings.commands[index] = form;
		else settings.commands.push(form);
		return wait(ok(), 600);
	},
	deleteCommand: async ({ name }) => {
		settings.commands = settings.commands.filter((command) => command.name !== name);
		return wait(ok());
	},
	saveSettings: async (patch) => {
		Object.assign(settings, Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)));
		const touchesConfig = ["freefall", "instructions", "instructionsMode", "projects"].some((key) => key in patch);
		return wait(touchesConfig ? ok() : { ok: true, message: "Saved.", restartNeeded: false }, 500);
	},
	quit: async () => undefined,
};

const listeners = new Set<(snapshot: Snapshot) => void>();

export function useSnapshot() {
	const [value, setValue] = useState<Snapshot | null>(null);
	useEffect(() => {
		listeners.add(setValue);
		void api.snapshot({ refresh: true }).then(setValue);
		return () => void listeners.delete(setValue);
	}, []);
	return [value, setValue] as const;
}

export function onShowReport(_listener: (id: string) => void) {
	return () => undefined;
}
