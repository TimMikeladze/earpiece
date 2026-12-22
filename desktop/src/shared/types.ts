// Types shared by the Bun main process and the webview.

export type CheckState = "ok" | "warn" | "fail";

export interface Check {
	id: string;
	label: string;
	state: CheckState;
	detail: string;
	// What's wrong in a few words, for the header and the banner. Set when state is "fail".
	problem?: string;
	action?: { id: CheckActionId; label: string; confirm?: string };
}

export type HostId = "claude" | "codex";

export type CheckActionId = "open-claude" | "restart-claude" | "open-codex" | "restart-codex" | "run-setup" | "open-config" | "reveal-config";

// A task the server reports as waiting or running.
export interface TaskRow {
	id: string;
	name: string;
	project: string;
	agent: string;
	waiting: boolean;
	startedAt: string;
}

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

export interface HostRef {
	id: HostId;
	name: string;
	restart: CheckActionId;
	restartNote: string;
}

export interface Snapshot {
	checks: Check[];
	summary: string;
	ready: boolean;
	tray: TrayState;
	waiting: number;
	running: number;
	tasks: TaskRow[];
	lastCall: string | null;
	// expired: ten minutes went by without a call.
	testLine: { since: string; heard: ActivityEntry | null; expired: boolean } | null;
	// False when activity logging is off or the installed server is too old to log calls.
	testable: boolean;
	// The app calls go through, or Claude Desktop when none is set up.
	host: HostRef;
	// Set while a running host still has an older config.yaml. at is when the file changed.
	restartFor: { at: string; host: HostRef } | null;
	// Changes when config.yaml or the registration does, so the window reloads its settings.
	configStamp: string;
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
	args: CommandArg[];
}

// type is the YAML value's type or the tool's schema type, so "5" for a string arg stays a string.
export interface CommandArg {
	key: string;
	value: string;
	type?: string;
}

export interface ParamInfo {
	type?: string;
	description?: string;
	enum?: string[];
}

export interface ToolInfo {
	name: string;
	description: string;
	readOnly: boolean;
	needsApproval: boolean;
	params: string[];
	required: string[];
	info: Record<string, ParamInfo>;
}

export interface ProjectForm {
	key: string;
	// The key as last read from config.yaml. Saving a changed key renames the project in voice commands too.
	original?: string;
	defaultAgent: string;
	launchCommand: string;
	worktreeRoot: string;
}

// Used by every project that doesn't set its own.
export interface DefaultsForm {
	defaultAgent: string;
	projectsRoot: string;
}

export interface AdapterInfo {
	name: string;
	label: string;
	bin: string;
	actions: string[];
	// Programs the adapter runs. path is null when none was found.
	programs: { name: string; path: string | null }[];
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
	adapters: AdapterInfo[];
	freefall: boolean;
	defaults: DefaultsForm;
	projects: ProjectForm[];
	instructions: string;
	instructionsMode: "append" | "replace";
	launchAtLogin: boolean;
	showIn: ShowIn;
	section: SectionId;
	// The full text the server gives the assistant, or null when it isn't running.
	assistantText: string | null;
	version: string | null;
	error: string | null;
	// False when config.yaml can't be read, so the panes don't offer to edit an empty config.
	readable: boolean;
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
			stopTestLine: { params: {}; response: Snapshot };
			pickFolder: { params: { from: string }; response: string | null };
			checkForUpdate: { params: {}; response: { ok: boolean; message: string } };
			// The window hides instead of closing while it has unsaved drafts.
			setDirty: { params: { dirty: boolean }; response: void };
			settings: { params: {}; response: SettingsData };
			saveCommand: { params: { original: string | null; form: CommandForm }; response: SaveResult };
			deleteCommand: { params: { name: string }; response: SaveResult };
			saveSettings: {
				params: {
					freefall?: boolean;
					instructions?: string;
					instructionsMode?: "append" | "replace";
					defaults?: DefaultsForm;
					projects?: ProjectForm[];
					// Keys the form was loaded with. Projects added to the file since are kept.
					knownProjects?: string[];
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
