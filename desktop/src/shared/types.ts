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

export type TrayState = "idle" | "acting" | "screen" | "problem";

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

export interface Snapshot {
	checks: Check[];
	summary: string;
	ready: boolean;
	tray: TrayState;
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

export interface CommandForm {
	name: string;
	description: string;
	triggers: string[];
	// Empty when the command works on any project.
	projects: string[];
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
	// The key as last read from config.yaml. Saving a changed key renames the project in voice commands too.
	original?: string;
	defaultAgent: string;
	launchCommand: string;
	worktreeRoot: string;
}

// The app window's sidebar sections.
export const SECTION_IDS = ["status", "general", "commands", "adapters", "projects", "instructions"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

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
	launchAtLogin: boolean;
	showIn: ShowIn;
	section: SectionId;
	error: string | null;
}

export type SaveResult =
	| { ok: true; message: string; restartNeeded: boolean }
	| { ok: false; error: string };

export type View = "app";

// Electrobun RPC schema. "bun" requests are handled in the main process.
export type EarpieceRPC = {
	bun: {
		requests: {
			snapshot: { params: { refresh?: boolean }; response: Snapshot };
			runAction: { params: { id: CheckActionId }; response: { ok: boolean; message: string } };
			startTestLine: { params: {}; response: Snapshot };
			openTask: { params: { id: string }; response: { ok: boolean; message: string } };
			openView: { params: { view: View }; response: void };
			settings: { params: {}; response: SettingsData };
			saveCommand: { params: { original: string | null; form: CommandForm }; response: SaveResult };
			deleteCommand: { params: { name: string }; response: SaveResult };
			saveSettings: {
				params: {
					freefall?: boolean;
					instructions?: string;
					instructionsMode?: "append" | "replace";
					projects?: ProjectForm[];
					launchAtLogin?: boolean;
					showIn?: ShowIn;
					section?: SectionId;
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
		};
	};
};
