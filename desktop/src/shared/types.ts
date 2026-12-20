// Types shared by the Bun main process and the webview.

export type CheckState = "ok" | "warn" | "fail";

export interface Check {
	id: string;
	label: string;
	state: CheckState;
	detail: string;
	action?: { id: CheckActionId; label: string; confirm?: string };
}

export type CheckActionId = "open-claude" | "restart-claude" | "run-setup" | "test-line" | "open-config" | "reveal-config";

export type TrayState = "idle" | "on-call" | "acting" | "screen" | "problem";

export interface ActivityEntry {
	at: string;
	pid: number;
	tool: string;
	adapter: string | null;
	readOnly: boolean;
	needsApproval: boolean;
	confirmed: boolean | null;
	args: Record<string, unknown>;
	outcome: "ok" | "error" | "refused" | "invalid";
	ms: number;
	images: number;
	result: string;
}

export interface LiveTask {
	id: string;
	name: string;
	app: string;
	project: string;
	worktreePath: string;
	agent: string;
	prompt: string;
	startedAt: string;
	state: string;
	status: string;
	title?: string;
	session: {
		transport: "orca" | "orca-chat" | "tmux" | "freefall";
		terminal?: string;
		session?: string;
		socket?: string;
		taskId?: number;
		mode?: string;
	};
}

export interface OnCallSession {
	id: string;
	start: string;
	end: string | null;
}

export interface Snapshot {
	checks: Check[];
	summary: string;
	ready: boolean;
	tray: TrayState;
	session: OnCallSession | null;
	live: ActivityEntry[];
	waiting: number;
	running: number;
	lastCall: string | null;
	testLine: { since: string; heard: ActivityEntry | null } | null;
	update: UpdateInfo | null;
	checkedAt: string;
}

// A newer earpiece is on npm. server and app are the installed versions, null when unknown.
export interface UpdateInfo {
	latest: string;
	server: string | null;
	app: string | null;
}

export interface ReportItem {
	at: string;
	title: string;
	detail: string;
}

export interface Report {
	session: OnCallSession;
	calls: number;
	waiting: LiveTask[];
	started: LiveTask[];
	approved: ReportItem[];
	screen: ReportItem[];
	notRun: ReportItem[];
	all: ActivityEntry[];
}

export interface SessionSummary {
	session: OnCallSession;
	calls: number;
}

export interface CommandForm {
	name: string;
	description: string;
	triggers: string[];
	params: { name: string; description: string; optional: boolean }[];
	mode: "prompt" | "tool";
	prompt: string;
	tool: string;
	args: { key: string; value: string }[];
}

export interface ToolInfo {
	name: string;
	description: string;
	readOnly: boolean;
	needsApproval: boolean;
	params: string[];
	required: string[];
}

export interface ProjectForm {
	key: string;
	defaultAgent: string;
	launchCommand: string;
	worktreeRoot: string;
}

// Where the app shows itself: the tray icon, the Dock icon, or both.
export type ShowIn = "menu-bar" | "dock" | "both";

export interface SettingsData {
	configPath: string;
	commands: CommandForm[];
	tools: ToolInfo[];
	adapters: { name: string; label: string; bin: string; actions: string[] }[];
	freefall: boolean;
	projects: ProjectForm[];
	instructions: string;
	instructionsMode: "append" | "replace";
	awayMinutes: number;
	launchAtLogin: boolean;
	showIn: ShowIn;
	error: string | null;
}

export type SaveResult =
	| { ok: true; message: string; restartNeeded: boolean }
	| { ok: false; error: string };

export type View = "app" | "report";

// Electrobun RPC schema. "bun" requests are handled in the main process.
export type EarpieceRPC = {
	bun: {
		requests: {
			snapshot: { params: { refresh?: boolean }; response: Snapshot };
			runAction: { params: { id: CheckActionId }; response: { ok: boolean; message: string } };
			goOut: { params: {}; response: Snapshot };
			comeBack: { params: {}; response: Snapshot };
			startTestLine: { params: {}; response: Snapshot };
			sessions: { params: {}; response: SessionSummary[] };
			report: { params: { id?: string }; response: Report | null };
			openTask: { params: { id: string }; response: { ok: boolean; message: string } };
			openView: { params: { view: View; reportId?: string }; response: void };
			settings: { params: {}; response: SettingsData };
			saveCommand: { params: { original: string | null; form: CommandForm }; response: SaveResult };
			deleteCommand: { params: { name: string }; response: SaveResult };
			saveSettings: {
				params: {
					freefall?: boolean;
					instructions?: string;
					instructionsMode?: "append" | "replace";
					projects?: ProjectForm[];
					awayMinutes?: number;
					launchAtLogin?: boolean;
					showIn?: ShowIn;
				};
				response: SaveResult;
			};
			quit: { params: {}; response: void };
		};
		messages: {};
	};
	webview: {
		requests: {};
		messages: {
			snapshotChanged: Snapshot;
			showReport: { id: string };
		};
	};
};
