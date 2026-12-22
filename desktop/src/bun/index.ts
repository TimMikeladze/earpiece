import { ApplicationMenu, BrowserView, BrowserWindow, Tray, Utils, app } from "electrobun/main";
import { existsSync, watch } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { AdapterInfo, CheckActionId, EarpieceRPC, LiveTask, SaveResult, SettingsData, ShowIn, Snapshot, TaskRow, TrayState, View } from "../shared/types";
import { readJournal, isScreen } from "./activity";
import { buildChecks, configError, hostToRestart, summarize } from "./checks";
import {
	editConfig, readCommands, readDefaults, readDocument, readProjects, setCommand, deleteCommand as removeCommand, setProjects, setScalar, validateForm,
} from "./config-edit";
import {
	activityPath, checkConfig, configModifiedAt, launcherVersion, tasksPath, writesJournal, type ConfigCheck, type RegistrationResult,
} from "./earpiece";
import { hostProcesses, openHost, pickHost, readHosts, restartHost, type HostState } from "./hosts";
import { writeIcons } from "./icons";
import { isRunning, isWaiting, ServerClient } from "./server-client";
import { loadState, saveState, type DesktopState } from "./state";
import * as system from "./system";
import { appVersion, fetchLatest, serverVersion, updateInfo } from "./updates";

const POLL_MS = 5_000;
const TASKS_MS = 30_000;
const TEST_LINE_MS = 10 * 60_000;
const PROGRAMS_MS = 60_000;
const UPDATE_MS = 6 * 60 * 60_000;

let hosts: HostState[] = readHosts();
// The entry of the host calls go through. The app checks, reads and edits that host's config.
let registration: RegistrationResult = pickHost(hosts).registration;
let client: ServerClient | null = null;
let state: DesktopState = loadState();
let configCheck: ConfigCheck | null = null;
let configCheckKey = "";
let tasks: LiveTask[] = [];
let tasksAt = 0;
let snapshot: Snapshot | null = null;
let latestVersion: string | null = null;
let dirty = false;
let hostVersion: { key: string; version: string | null } | null = null;

const icons = writeIcons(join(Utils.paths.userData, "icons"));

function configPath() {
	return registration.ok ? registration.registration.configPath : join(dirname(tasksPath("")), "config.yaml");
}

function journalPath() {
	return activityPath(configPath(), registration.ok ? registration.registration.env : {});
}

function serverClient() {
	if (!registration.ok || registration.registration.problem) return null;
	client ??= new ServerClient(registration.registration);
	return client;
}

// The app's server copy reads the config at startup, so a change needs a new one.
function resetClient() {
	client?.stop();
	client = null;
	tasksAt = 0;
}

// ---------- snapshot ----------
async function refreshTasks() {
	const server = serverClient();
	if (!server || Date.now() - tasksAt < TASKS_MS) return;
	tasksAt = Date.now();
	try {
		tasks = await server.tasks();
	} catch (error) {
		console.error("tasks failed:", error);
	}
}

// Returns true when a new check ran, so the caller can refresh again.
async function refreshConfigCheck(): Promise<boolean> {
	if (!registration.ok || registration.registration.problem) return false;
	const { serverPath, command, args, configPath: path } = registration.registration;
	// An update replaces server.js in place, so its own time counts too.
	void refreshHostVersion();
	const key = [command, ...args, serverPath, serverPath && configModifiedAt(serverPath)?.getTime(), configModifiedAt(path)?.getTime()].join(":");
	if (key === configCheckKey) return false;
	if (configCheckKey !== "") resetClient();
	configCheckKey = key;
	const result = await checkConfig(registration.registration);
	// A newer edit started its own check while this one ran.
	if (key !== configCheckKey) return true;
	configCheck = result;
	return true;
}

// Asked once per entry and host start, since an npx entry can pick up a new version then.
async function refreshHostVersion() {
	if (!registration.ok || registration.registration.serverPath) return void (hostVersion = null);
	const key = [registration.registration.command, ...registration.registration.args, pickHost(hosts).process?.pid].join(" ");
	if (hostVersion?.key === key) return;
	hostVersion = { key, version: null };
	const version = await launcherVersion(registration.registration);
	if (hostVersion?.key !== key) return;
	hostVersion = { key, version };
	void refresh();
}

function trayState(ready: boolean, journal: ReturnType<typeof readJournal>, now: number): TrayState {
	if (!ready) return "problem";
	const recent = (ms: number) => journal.filter((entry) => now - Date.parse(entry.at) < ms);
	const freefallRunning = tasks.some((task) => task.session.transport === "freefall" && isRunning(task));
	if (freefallRunning || recent(60_000).some(isScreen)) return "screen";
	if (recent(10_000).length) return "acting";
	return "idle";
}

const taskRows = (): TaskRow[] => tasks
	.filter((task) => isWaiting(task) || isRunning(task))
	.map((task) => ({ id: task.id, name: task.name, project: task.project, agent: task.agent, waiting: isWaiting(task), startedAt: task.startedAt }))
	.sort((a, b) => Number(b.waiting) - Number(a.waiting) || b.startedAt.localeCompare(a.startedAt));

const hostRef = ({ id, name, restart, restartNote }: HostState) => ({ id, name, restart, restartNote });

async function buildSnapshot(): Promise<Snapshot> {
	const now = new Date();
	const [assertions, power, clamshell, network, processes] = await Promise.all([
		system.sleepAssertions(), system.power(), system.clamshell(), system.online(), hostProcesses(),
	]);
	hosts = readHosts(processes);
	const host = pickHost(hosts);
	registration = host.registration;
	const restart = hostToRestart({ hosts, configModified: registration.ok ? configModifiedAt(registration.registration.configPath) : null, configCheck });
	const file = journalPath();
	const journal = readJournal(file);
	const configModified = registration.ok ? configModifiedAt(registration.registration.configPath) : null;
	const checks = buildChecks({
		assertions,
		power,
		clamshell,
		network,
		hosts,
		configCheck,
		launcherVersion: hostVersion?.version ?? null,
		latestVersion,
		configModified,
		lastCall: journal.at(-1) ?? null,
		journal: file,
		journalSupported: registration.ok && writesJournal(registration.registration),
		now,
	});
	const { ready, summary } = summarize(checks);
	const testLineSince = state.testLineSince;
	const heard = testLineSince ? journal.find((entry) => entry.at >= testLineSince) ?? null : null;
	const waited = testLineSince ? now.getTime() - Date.parse(testLineSince) : 0;
	const rows = taskRows();
	return {
		checks,
		summary,
		ready,
		tray: trayState(ready, journal, now.getTime()),
		waiting: rows.filter((row) => row.waiting).length,
		running: rows.filter((row) => !row.waiting).length,
		tasks: rows,
		lastCall: journal.at(-1)?.at ?? null,
		// A result stays for ten minutes and a missed one for an hour, so it's still there when you come back.
		testLine: testLineSince && waited < (heard ? 1 : 6) * TEST_LINE_MS ? { since: testLineSince, heard, expired: !heard && waited >= TEST_LINE_MS } : null,
		testable: file !== null && (!registration.ok || writesJournal(registration.registration)),
		host: hostRef(host),
		restartFor: restart ? { at: configModified!.toISOString(), host: hostRef(restart) } : null,
		configStamp: [configPath(), configModifiedAt(configPath())?.getTime() ?? 0, registration.ok ? registration.registration.problem ?? "" : registration.reason].join("|"),
		update: currentUpdate(),
		checkedAt: now.toISOString(),
	};
}

let refreshing: Promise<Snapshot> | null = null;
function refresh(): Promise<Snapshot> {
	refreshing ??= (async () => {
		try {
			void refreshConfigCheck().then((changed) => { if (changed) void refresh(); });
			void refreshTasks();
			snapshot = await buildSnapshot();
			applyTray(snapshot.tray);
			for (const view of views.values()) view.rpc?.send.snapshotChanged(snapshot);
			return snapshot;
		} finally {
			refreshing = null;
		}
	})();
	return refreshing;
}

// ---------- updates ----------
// Read on every snapshot, so a finished update clears the sidebar card without a new npm request.
// Unknown for npx, which keeps its own copy.
function installedServer() {
	return registration.ok && registration.registration.serverPath ? serverVersion(registration.registration.serverPath) : null;
}

function currentUpdate() {
	return updateInfo(latestVersion, installedServer(), appVersion());
}

// Returns false when npm didn't answer.
async function checkForUpdate() {
	const latest = await fetchLatest();
	latestVersion = latest ?? latestVersion;
	const update = currentUpdate();
	if (!update || update.latest === state.notifiedVersion) return latest !== null;
	state = { ...state, notifiedVersion: update.latest };
	saveState(state);
	try {
		Utils.showNotification({ id: "update", title: `Earpiece ${update.latest} is out`, body: "Open Earpiece to update." });
	} catch (error) {
		console.error("update notification failed:", error);
	}
	void refresh();
	return latest !== null;
}

app.on("notification-clicked", () => openWindow("app"));

// ---------- tray ----------
let tray: Tray | null = null;
let trayIconState: TrayState | null = null;

function createTray(stateName: TrayState) {
	const icon = icons[stateName];
	tray = new Tray({ image: icon.path, template: icon.template, width: 18, height: 18 });
	tray.on("tray-clicked", () => openWindow("app"));
}

const showsTray = () => state.showIn !== "dock";

// Electrobun's setImage drops the template flag, which turns a template icon
// black on a dark menu bar. A new tray keeps it.
function applyTray(next: TrayState) {
	if (next === trayIconState) return;
	trayIconState = next;
	tray?.remove();
	tray = null;
	if (showsTray()) createTray(next);
}

// ---------- menu bar and Dock ----------
// LSUIElement starts the app without a Dock icon; showing one switches the activation
// policy at runtime, which also brings up the app menu below.
function applyShowIn(showIn: ShowIn) {
	tray?.remove();
	tray = null;
	if (showIn !== "dock") createTray(trayIconState ?? "idle");
	Utils.setDockIconVisible(showIn !== "menu-bar");
	// Hiding the Dock icon deactivates the app, which sends its windows behind others.
	for (const { window } of views.values()) window.activate();
}

ApplicationMenu.setApplicationMenu([
	{
		submenu: [
			{ label: "Settings…", action: "open-app", accelerator: "CommandOrControl+," },
			{ type: "separator" },
			{ role: "hide" },
			{ role: "hideOthers" },
			{ role: "showAll" },
			{ type: "separator" },
			{ label: "Quit Earpiece", action: "quit", accelerator: "CommandOrControl+Q" },
		],
	},
	{
		label: "Edit",
		submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }],
	},
	{ label: "Window", submenu: [{ role: "minimize" }, { role: "zoom" }, { role: "close" }, { type: "separator" }, { role: "bringAllToFront" }] },
]);
ApplicationMenu.on("application-menu-clicked", (event) => {
	const action = (event as { data?: { action?: string } }).data?.action;
	if (action === "open-app") openWindow("app");
	if (action === "quit") void handlers.quit();
});

// Clicking the Dock icon, or opening the app again from Finder or Spotlight while it runs.
// Electrobun shows the Dock icon on reopen, so menu-bar-only hides it again.
app.on("reopen", () => {
	if (state.showIn === "menu-bar") Utils.setDockIconVisible(false);
	openWindow("app");
});

// ---------- windows ----------
type WindowEntry = { window: BrowserWindow; rpc: ReturnType<typeof makeRPC> | null };
const views = new Map<View, WindowEntry>();

function makeRPC() {
	return BrowserView.defineRPC<EarpieceRPC>({
		maxRequestTime: 60_000,
		handlers: { requests: handlers, messages: {} },
	});
}

function viewUrl(view: View) {
	return `views://mainview/index.html#${view}`;
}

function openWindow(view: View) {
	const existing = views.get(view);
	if (existing) {
		existing.window.show();
		existing.window.activate();
		return;
	}
	const rpc = makeRPC();
	const window = new BrowserWindow({
		title: "Earpiece",
		url: viewUrl(view),
		rpc,
		titleBarStyle: "hiddenInset",
		frame: { width: 1120, height: 760, x: 160, y: 120 },
		// Centered before it's shown, so it doesn't appear at x/y and then jump.
		hidden: true,
	});
	window.on("close", () => {
		views.delete(view);
		dirty = false;
	});
	// Closing would drop unsaved drafts with the webview. Hidden, they're there on the next open.
	window.on("will-close", (event) => {
		if (!dirty) return;
		(event as { response?: { allow: boolean } }).response = { allow: false };
		window.hide();
	});
	views.set(view, { window, rpc });
	window.center();
	window.show();
	window.activate();
}

// ---------- actions ----------
async function runSetup() {
	// @latest, or npx reuses whatever version it cached last time.
	// Setup registers Claude Desktop, so someone who only uses Codex gets just the app.
	const codexOnly = hosts.some((host) => host.id === "codex" && host.registration.ok) && !hosts.some((host) => host.id === "claude" && host.registration.ok);
	const script = `tell application "Terminal" to do script "npx -y earpiece@latest${codexOnly ? " app" : ""}"\ntell application "Terminal" to activate`;
	return system.run("osascript", ["-e", script]);
}

async function openTask(task: LiveTask): Promise<{ ok: boolean; message: string }> {
	if ((task.session.transport === "orca" || task.session.transport === "orca-chat") && task.session.terminal) {
		const orca = existsSync("/Applications/Orca.app/Contents/Resources/bin/orca") ? "/Applications/Orca.app/Contents/Resources/bin/orca" : "orca";
		await system.run("open", ["-a", "Orca"]);
		const result = await system.run(orca, ["terminal", "switch", "--terminal", task.session.terminal]);
		return result.ok ? { ok: true, message: "Opened in Orca." } : { ok: false, message: result.stderr.trim() || "Orca couldn't show that terminal." };
	}
	if (task.session.transport === "tmux" && task.session.session) {
		const socket = task.session.socket ? `-S ${JSON.stringify(task.session.socket)} ` : "";
		const command = `tmux ${socket}attach -t ${JSON.stringify(task.session.session)}`.replace(/"/g, '\\"');
		const result = await system.run("osascript", ["-e", `tell application "Terminal" to do script "${command}"`, "-e", 'tell application "Terminal" to activate']);
		return result.ok ? { ok: true, message: "Attached in Terminal." } : { ok: false, message: result.stderr.trim() };
	}
	await system.run("open", [task.worktreePath]);
	return { ok: true, message: "Opened the folder." };
}

async function setLaunchAtLogin(enabled: boolean) {
	// process.execPath is <App>.app/Contents/MacOS/bun.
	const app = resolve(dirname(process.execPath), "..", "..");
	const name = app.split("/").pop()!.replace(/\.app$/, "");
	const script = enabled
		? `tell application "System Events" to make login item at end with properties {path:"${app}", hidden:true}`
		: `tell application "System Events" to delete (every login item whose name is "${name}")`;
	return system.run("osascript", ["-e", script]);
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

// Saves run one at a time, so two panes saving at once can't drop each other's edit.
let saving: Promise<unknown> = Promise.resolve();
function withConfig(mutate: (document: ReturnType<typeof readDocument>) => void): Promise<SaveResult> {
	const save = saving.then(async (): Promise<SaveResult> => {
		if (!registration.ok) return { ok: false, error: `${registration.reason} Run setup from Status first.` };
		const target = registration.registration;
		if (target.problem) return { ok: false, error: `${target.problem} Run setup from Status first.` };
		try {
			const result = await editConfig(target.configPath, target, mutate);
			if (result.ok) {
				// The window reloads its settings right after this, before the next check runs.
				resetClient();
				void refresh();
			}
			return result;
		} catch (error) {
			return { ok: false, error: message(error) };
		}
	});
	saving = save;
	return save;
}

// ---------- programs the adapters run ----------
// Starting a Claude Code or Codex task needs tmux as well as the agent.
const PROGRAMS: Record<string, string[]> = { claude: ["claude", "tmux"], codex: ["codex", "tmux"] };
let programs: { at: number; key: string; found: Promise<Record<string, string | null>> } | null = null;

async function withPrograms(adapters: Omit<AdapterInfo, "programs">[], binaries: Record<string, unknown>): Promise<AdapterInfo[]> {
	const env = registration.ok ? registration.registration.env : {};
	const needs = (adapter: Omit<AdapterInfo, "programs">) => PROGRAMS[adapter.name] ?? (adapter.bin ? [adapter.bin] : []);
	const names = [...new Set(adapters.flatMap(needs))];
	const directory = dirname(configPath());
	const expand = (path: string) => (!path.includes("/") ? path : path.startsWith("~/") ? join(homedir(), path.slice(2)) : resolve(directory, path));
	const configured = Object.fromEntries(names.flatMap((name) => {
		const path = env[`${name.toUpperCase()}_BIN`]?.trim() || binaries[name];
		return typeof path === "string" && path ? [[name, expand(path)]] : [];
	}));
	const key = JSON.stringify([names, configured]);
	// A missing program is looked up in the login shell, which can take seconds. After the
	// first time the last answer is used while a new one loads.
	const last = programs?.key === key ? programs : null;
	if (!last || Date.now() - last.at > PROGRAMS_MS) programs = { at: Date.now(), key, found: system.findPrograms(names, configured) };
	const found = await (last ?? programs!).found;
	return adapters.map((adapter) => ({ ...adapter, programs: needs(adapter).map((name) => ({ name, path: found[name] ? system.tilde(found[name]) : null })) }));
}

const handlers = {
	snapshot: async ({ refresh: force }: { refresh?: boolean }) => (force || !snapshot ? refresh() : snapshot),
	runAction: async ({ id }: { id: CheckActionId }) => {
		const result = await (async () => {
			switch (id) {
				case "open-claude":
					return openHost("claude");
				case "open-codex":
					return openHost("codex");
				case "restart-claude":
					return restartHost("claude");
				case "restart-codex":
					return restartHost("codex");
				case "run-setup": {
					const result = await runSetup();
					return { ok: result.ok, message: result.ok ? "Setup is running in Terminal." : result.stderr.trim() };
				}
				case "open-config": {
					const result = await system.run("open", ["-t", configPath()]);
					return { ok: result.ok, message: result.ok ? "Opened config.yaml." : result.stderr.trim() };
				}
				case "reveal-config": {
					const result = await system.run("open", ["-R", configPath()]);
					return { ok: result.ok, message: result.ok ? "Showing config.yaml in Finder." : result.stderr.trim() };
				}
			}
		})();
		await refresh();
		return result;
	},
	startTestLine: async () => {
		state = { ...state, testLineSince: new Date().toISOString() };
		saveState(state);
		return refresh();
	},
	openTask: async ({ id }: { id: string }) => {
		const task = tasks.find((t) => t.id === id);
		return task ? openTask(task) : { ok: false, message: "That task isn't in the registry anymore." };
	},
	stopTestLine: async () => {
		state = { ...state, testLineSince: null };
		saveState(state);
		return refresh();
	},
	pickFolder: async ({ from }: { from: string }) => {
		const start = from.startsWith("~/") ? join(homedir(), from.slice(2)) : from;
		const [picked] = await Utils.openFileDialog({ startingFolder: start && existsSync(start) ? start : homedir(), canChooseFiles: false, canChooseDirectory: true, allowsMultipleSelection: false });
		if (!picked) return null;
		return system.tilde(picked);
	},
	checkForUpdate: async () => {
		if (!(await checkForUpdate())) return { ok: false, message: "Couldn't reach npm. Try again later." };
		await refresh();
		const update = currentUpdate();
		return { ok: true, message: update ? `Earpiece ${update.latest} is out.` : "Earpiece is up to date." };
	},
	setDirty: async (params: { dirty: boolean }) => {
		dirty = params.dirty;
	},
	settings: async (): Promise<SettingsData> => {
		const server = serverClient();
		const [tools, adapters] = server ? await Promise.all([server.tools().catch(() => []), server.adapters().catch(() => [])]) : [[], []];
		const instructions = (value: unknown) => (typeof value === "string" ? value.trimEnd() : "");
		let document;
		let error: string | null = registration.ok ? null : registration.reason;
		try {
			document = readDocument(configPath());
		} catch (e) {
			error = configError(message(e), configPath());
		}
		const config = (document?.toJS() ?? {}) as { freefall?: unknown; instructions?: unknown; instructionsMode?: unknown; binaries?: Record<string, unknown> | null };
		return {
			configPath: system.tilde(configPath()),
			commands: document ? readCommands(document) : [],
			tools,
			adapters: await withPrograms(adapters, config.binaries ?? {}),
			freefall: Boolean(config.freefall),
			defaults: document ? readDefaults(document) : { defaultAgent: "", projectsRoot: "" },
			projects: document ? readProjects(document) : [],
			instructions: instructions(config.instructions),
			instructionsMode: config.instructionsMode === "replace" ? "replace" : "append",
			launchAtLogin: state.launchAtLogin,
			showIn: state.showIn,
			section: state.section,
			assistantText: server?.instructions ?? null,
			version: appVersion() ?? installedServer(),
			error,
			readable: document !== undefined,
		};
	},
	saveCommand: async ({ original, form }: { original: string | null; form: Parameters<typeof setCommand>[2] }) => {
		const invalid = validateForm(form);
		if (invalid) return { ok: false, error: invalid } satisfies SaveResult;
		return withConfig((document) => setCommand(document, original, form));
	},
	deleteCommand: async ({ name }: { name: string }) => withConfig((document) => removeCommand(document, name)),
	saveSettings: async (params: Parameters<EarpieceHandlers["saveSettings"]>[0]) => {
		if (params.launchAtLogin !== undefined || params.showIn !== undefined) {
			if (params.launchAtLogin !== undefined && params.launchAtLogin !== state.launchAtLogin) {
				const result = await setLaunchAtLogin(params.launchAtLogin);
				if (!result.ok) return { ok: false, error: result.stderr.trim() || "System Events refused the login item." } satisfies SaveResult;
			}
			state = { ...state, ...(params.launchAtLogin !== undefined ? { launchAtLogin: params.launchAtLogin } : {}), ...(params.showIn !== undefined ? { showIn: params.showIn } : {}) };
			saveState(state);
			if (params.showIn !== undefined) applyShowIn(state.showIn);
		}
		if (params.section !== undefined && params.section !== state.section) {
			state = { ...state, section: params.section };
			saveState(state);
		}
		const touchesConfig = ["freefall", "instructions", "instructionsMode", "projects", "defaults"].some((key) => key in params);
		if (!touchesConfig) return { ok: true, message: "Saved.", restartNeeded: false } satisfies SaveResult;
		return withConfig((document) => {
			if (params.freefall !== undefined) setScalar(document, "freefall", params.freefall, (v) => v === false);
			if (params.instructions !== undefined) setScalar(document, "instructions", params.instructions.trim());
			if (params.instructionsMode !== undefined) setScalar(document, "instructionsMode", params.instructionsMode, (v) => v === "append");
			if (params.projects !== undefined) setProjects(document, params.projects, params.knownProjects);
			if (params.defaults) for (const key of ["defaultAgent", "projectsRoot"] as const) setScalar(document, key, params.defaults[key].trim());
		});
	},
	quit: async () => {
		if (dirty) {
			const { response } = await Utils.showMessageBox({
				type: "warning", title: "Quit Earpiece?", message: "You have unsaved changes.", detail: "Quitting drops them.",
				buttons: ["Quit", "Cancel"], defaultId: 1, cancelId: 1,
			});
			if (response !== 0) return openWindow("app");
		}
		client?.stop();
		tray?.remove();
		setTimeout(() => process.exit(0), 50);
	},
};

type EarpieceHandlers = { [K in keyof EarpieceRPC["bun"]["requests"]]: (params: EarpieceRPC["bun"]["requests"][K]["params"]) => Promise<EarpieceRPC["bun"]["requests"][K]["response"]> };
handlers satisfies EarpieceHandlers;

// ---------- start ----------
trayIconState = "idle";
applyShowIn(state.showIn);
void refresh();
setInterval(() => void refresh(), POLL_MS);
// Starts the server copy and finds the programs now, so the first window opens without the wait.
void handlers.settings();
void checkForUpdate();
setInterval(() => void checkForUpdate(), UPDATE_MS);

// Config edits made outside the app show up in the checklist without waiting for a poll.
try {
	const configDir = dirname(configPath());
	if (existsSync(configDir)) watch(configDir, () => void refresh());
} catch {
	// Polling still covers it.
}

// Test hook, only with EARPIECE_DESKTOP_DRIVE set: each line appended to that file is
// {"tray":true} to click the tray icon, or {"view":"app","js":"..."} to run script
// in one of the app's own windows. Used to click through the UI without the mouse.
if (process.env.EARPIECE_DESKTOP_DRIVE) {
	const file = process.env.EARPIECE_DESKTOP_DRIVE;
	let handled = 0;
	setInterval(() => {
		if (!existsSync(file)) return;
		const lines = require("node:fs").readFileSync(file, "utf8").split("\n").filter(Boolean) as string[];
		for (const line of lines.slice(handled)) {
			try {
				const step = JSON.parse(line) as { tray?: boolean; view?: View; js?: string };
				if (step.tray) openWindow("app");
				else if (step.view && step.js) views.get(step.view)?.window.webview.executeJavascript(step.js);
			} catch (error) {
				console.error("drive step failed:", error);
			}
		}
		handled = lines.length;
	}, 500);
}
