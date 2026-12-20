import { ApplicationMenu, BrowserView, BrowserWindow, Tray, Utils, app } from "electrobun/main";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, watch } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { CheckActionId, EarpieceRPC, LiveTask, SaveResult, ShowIn, Snapshot, TrayState, View } from "../shared/types";
import { readJournal, isScreen } from "./activity";
import { buildChecks, summarize } from "./checks";
import {
	readCommands, readDocument, readProjects, saveDocument, setCommand, deleteCommand as removeCommand, setProjects, setScalar, validateForm,
} from "./config-edit";
import {
	activityPath, checkConfig, configModifiedAt, openClaude, readRegistration, restartClaude, tasksPath, writesJournal, type ConfigCheck, type RegistrationResult,
} from "./earpiece";
import { writeIcons } from "./icons";
import { buildReport } from "./report";
import { isRunning, isWaiting, ServerClient } from "./server-client";
import { AwayTracker, endSession, loadState, openSession, saveState, startSession, type DesktopState } from "./state";
import * as system from "./system";
import { appVersion, fetchLatest, serverVersion, updateInfo } from "./updates";

const POLL_MS = 5_000;
const TASKS_MS = 30_000;
const TEST_LINE_MS = 10 * 60_000;
const UPDATE_MS = 6 * 60 * 60_000;

let registration: RegistrationResult = readRegistration();
let client: ServerClient | null = null;
let state: DesktopState = loadState();
let caffeinate: ChildProcess | null = null;
let configCheck: ConfigCheck | null = null;
let configCheckKey = "";
let tasks: LiveTask[] = [];
let tasksAt = 0;
let snapshot: Snapshot | null = null;
let away = new AwayTracker(state.awayMinutes * 60);
let latestVersion: string | null = null;

const icons = writeIcons(join(Utils.paths.userData, "icons"));

function configPath() {
	return registration.ok ? registration.registration.configPath : join(dirname(tasksPath("")), "config.yaml");
}

function journalPath() {
	return activityPath(configPath(), registration.ok ? registration.registration.env : {});
}

function serverClient() {
	if (!registration.ok) return null;
	client ??= new ServerClient(registration.registration);
	return client;
}

// ---------- staying awake ----------
function holdAwake() {
	if (caffeinate) return;
	// -i blocks idle sleep, -w ends caffeinate if this app dies.
	caffeinate = spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore" });
	caffeinate.on("exit", () => (caffeinate = null));
}

function releaseAwake() {
	caffeinate?.kill();
	caffeinate = null;
}

// ---------- snapshot ----------
async function refreshTasks(force = false) {
	const server = serverClient();
	if (!server || (!force && Date.now() - tasksAt < TASKS_MS)) return;
	tasksAt = Date.now();
	try {
		tasks = await server.tasks();
	} catch (error) {
		console.error("tasks failed:", error);
	}
}

// Returns true when a new check ran, so the caller can refresh again.
async function refreshConfigCheck(): Promise<boolean> {
	if (!registration.ok) return false;
	const path = registration.registration.configPath;
	const key = `${registration.registration.serverPath}:${configModifiedAt(path)?.getTime() ?? 0}`;
	if (key === configCheckKey) return false;
	const changed = configCheckKey !== "";
	configCheckKey = key;
	configCheck = null;
	configCheck = await checkConfig(registration.registration);
	if (changed) {
		// The app's server copy reads the config at startup.
		client?.stop();
		client = null;
		tasksAt = 0;
	}
	return true;
}

function trayState(ready: boolean, journal: ReturnType<typeof readJournal>, now: number): TrayState {
	if (!ready) return "problem";
	const recent = (ms: number) => journal.filter((entry) => now - Date.parse(entry.at) < ms);
	const freefallRunning = tasks.some((task) => task.session.transport === "freefall" && isRunning(task));
	if (freefallRunning || recent(60_000).some(isScreen)) return "screen";
	if (recent(10_000).length) return "acting";
	return openSession(state) ? "on-call" : "idle";
}

async function buildSnapshot(): Promise<Snapshot> {
	registration = readRegistration();
	const now = new Date();
	const [assertions, power, clamshell, network, claude] = await Promise.all([
		system.sleepAssertions(), system.power(), system.clamshell(), system.online(), system.claudeProcess(),
	]);
	const file = journalPath();
	const journal = readJournal(file);
	const checks = buildChecks({
		assertions: assertions.filter((a) => a.pid !== caffeinate?.pid),
		holdingAwake: Boolean(caffeinate),
		power,
		clamshell,
		network,
		claude,
		registration,
		configCheck,
		configModified: registration.ok ? configModifiedAt(registration.registration.configPath) : null,
		lastCall: journal.at(-1) ?? null,
		journal: file,
		journalSupported: registration.ok && writesJournal(registration.registration),
		now,
	});
	const { ready, summary } = summarize(checks);
	const session = openSession(state);
	const since = session?.start ?? null;
	const testLineSince = state.testLineSince && now.getTime() - Date.parse(state.testLineSince) < TEST_LINE_MS ? state.testLineSince : null;
	return {
		checks,
		summary,
		ready,
		tray: trayState(ready, journal, now.getTime()),
		session,
		live: (since ? journal.filter((entry) => entry.at >= since) : journal).slice(-8).reverse(),
		waiting: tasks.filter(isWaiting).length,
		running: tasks.filter(isRunning).length,
		lastCall: journal.at(-1)?.at ?? null,
		testLine: testLineSince ? { since: testLineSince, heard: journal.find((entry) => entry.at >= testLineSince) ?? null } : null,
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
function currentUpdate() {
	return updateInfo(latestVersion, registration.ok ? serverVersion(registration.registration.serverPath) : null, appVersion());
}

async function checkForUpdate() {
	latestVersion = (await fetchLatest()) ?? latestVersion;
	const update = currentUpdate();
	if (!update || update.latest === state.notifiedVersion) return;
	state = { ...state, notifiedVersion: update.latest };
	saveState(state);
	try {
		Utils.showNotification({ id: "update", title: `Earpiece ${update.latest} is out`, body: "Open Earpiece to update." });
	} catch (error) {
		console.error("update notification failed:", error);
	}
	void refresh();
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

function openWindow(view: View, hash = "") {
	const existing = views.get(view);
	if (existing) {
		if (hash) existing.rpc?.send.showReport({ id: hash });
		existing.window.show();
		existing.window.activate();
		return;
	}
	const rpc = makeRPC();
	const size = view === "report" ? { width: 1080, height: 760 } : { width: 1120, height: 760 };
	const window = new BrowserWindow({
		title: view === "report" ? "Away report" : "Earpiece",
		url: viewUrl(view) + (hash ? `/${encodeURIComponent(hash)}` : ""),
		rpc,
		titleBarStyle: "hiddenInset",
		frame: { ...size, x: 160, y: 120 },
		// Centered before it's shown, so it doesn't appear at x/y and then jump.
		hidden: true,
	});
	window.on("close", () => views.delete(view));
	views.set(view, { window, rpc });
	window.center();
	window.show();
	window.activate();
}

// ---------- on call ----------
function goOut() {
	state = startSession({ ...state, testLineSince: null });
	saveState(state);
	away = new AwayTracker(state.awayMinutes * 60);
	holdAwake();
}

function comeBack(): string | null {
	const session = openSession(state);
	if (!session) return null;
	state = endSession(state);
	saveState(state);
	releaseAwake();
	return session.id;
}

async function watchAway() {
	if (!openSession(state)) return;
	const idle = await system.idleSeconds();
	if (idle === null || !away.observe(idle)) return;
	const id = comeBack();
	await refreshTasks(true);
	await refresh();
	if (id) openWindow("report", id);
}

// ---------- actions ----------
async function runSetup() {
	// @latest, or npx reuses whatever version it cached last time.
	const script = 'tell application "Terminal" to do script "npx -y earpiece@latest"\ntell application "Terminal" to activate';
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

async function withConfig(mutate: (document: ReturnType<typeof readDocument>) => void): Promise<SaveResult> {
	if (!registration.ok) return { ok: false, error: registration.reason };
	try {
		const document = readDocument(registration.registration.configPath);
		mutate(document);
		const result = await saveDocument(registration.registration.configPath, document, registration.registration);
		if (result.ok) void refresh();
		return result;
	} catch (error) {
		return { ok: false, error: error instanceof Error ? error.message : String(error) };
	}
}

const handlers = {
	snapshot: async ({ refresh: force }: { refresh?: boolean }) => (force || !snapshot ? refresh() : snapshot),
	runAction: async ({ id }: { id: CheckActionId }) => {
		const result = await (async () => {
			switch (id) {
				case "open-claude": {
					const opened = await openClaude();
					return { ok: opened.ok, message: opened.ok ? "Opening Claude Desktop." : opened.stderr.trim() };
				}
				case "restart-claude":
					return restartClaude();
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
				case "test-line":
					state = { ...state, testLineSince: new Date().toISOString() };
					saveState(state);
					return { ok: true, message: "Waiting for a call from your phone." };
			}
		})();
		await refresh();
		return result;
	},
	goOut: async () => {
		goOut();
		return refresh();
	},
	comeBack: async () => {
		const id = comeBack();
		const next = await refresh();
		if (id) openWindow("report", id);
		return next;
	},
	startTestLine: async () => {
		state = { ...state, testLineSince: new Date().toISOString() };
		saveState(state);
		return refresh();
	},
	sessions: async () => {
		const journal = readJournal(journalPath());
		return [...state.sessions].reverse().map((session) => ({
			session,
			calls: journal.filter((entry) => entry.at >= session.start && (session.end === null || entry.at <= session.end)).length,
		}));
	},
	report: async ({ id }: { id?: string }) => {
		const session = id ? state.sessions.find((s) => s.id === id) : state.sessions.at(-1);
		if (!session) return null;
		await refreshTasks(true);
		return buildReport(session, readJournal(journalPath()), tasks);
	},
	openTask: async ({ id }: { id: string }) => {
		const task = tasks.find((t) => t.id === id);
		return task ? openTask(task) : { ok: false, message: "That task isn't in the registry anymore." };
	},
	openView: async ({ view, reportId }: { view: View; reportId?: string }) => {
		openWindow(view, reportId);
	},
	settings: async () => {
		const server = serverClient();
		const [tools, adapters] = server ? await Promise.all([server.tools().catch(() => []), server.adapters().catch(() => [])]) : [[], []];
		let document;
		let error: string | null = registration.ok ? null : registration.reason;
		try {
			document = readDocument(configPath());
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
		const config = (document?.toJS() ?? {}) as { freefall?: boolean; instructions?: string; instructionsMode?: "append" | "replace" };
		return {
			configPath: configPath(),
			commands: document ? readCommands(document) : [],
			tools,
			adapters,
			freefall: Boolean(config.freefall),
			projects: document ? readProjects(document) : [],
			instructions: config.instructions ?? "",
			instructionsMode: config.instructionsMode ?? "append",
			awayMinutes: state.awayMinutes,
			launchAtLogin: state.launchAtLogin,
			showIn: state.showIn,
			error,
		};
	},
	saveCommand: async ({ original, form }: { original: string | null; form: Parameters<typeof setCommand>[2] }) => {
		const invalid = validateForm(form);
		if (invalid) return { ok: false, error: invalid } satisfies SaveResult;
		return withConfig((document) => setCommand(document, original, form));
	},
	deleteCommand: async ({ name }: { name: string }) => withConfig((document) => removeCommand(document, name)),
	saveSettings: async (params: Parameters<EarpieceHandlers["saveSettings"]>[0]) => {
		if (params.awayMinutes !== undefined || params.launchAtLogin !== undefined || params.showIn !== undefined) {
			if (params.launchAtLogin !== undefined && params.launchAtLogin !== state.launchAtLogin) {
				const result = await setLaunchAtLogin(params.launchAtLogin);
				if (!result.ok) return { ok: false, error: result.stderr.trim() || "System Events refused the login item." } satisfies SaveResult;
			}
			state = { ...state, ...(params.awayMinutes !== undefined ? { awayMinutes: Math.max(1, Math.round(params.awayMinutes)) } : {}), ...(params.launchAtLogin !== undefined ? { launchAtLogin: params.launchAtLogin } : {}), ...(params.showIn !== undefined ? { showIn: params.showIn } : {}) };
			saveState(state);
			if (params.showIn !== undefined) applyShowIn(state.showIn);
			away = new AwayTracker(state.awayMinutes * 60);
		}
		const touchesConfig = ["freefall", "instructions", "instructionsMode", "projects"].some((key) => key in params);
		if (!touchesConfig) return { ok: true, message: "Saved.", restartNeeded: false } satisfies SaveResult;
		return withConfig((document) => {
			if (params.freefall !== undefined) setScalar(document, "freefall", params.freefall, (v) => v === false);
			if (params.instructions !== undefined) setScalar(document, "instructions", params.instructions.trim());
			if (params.instructionsMode !== undefined) setScalar(document, "instructionsMode", params.instructionsMode, (v) => v === "append");
			if (params.projects !== undefined) setProjects(document, params.projects);
		});
	},
	quit: async () => {
		releaseAwake();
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
if (openSession(state)) holdAwake();
void refresh();
setInterval(() => void refresh().then(() => watchAway()), POLL_MS);
void checkForUpdate();
setInterval(() => void checkForUpdate(), UPDATE_MS);

// Config edits made outside the app show up in the checklist without waiting for a poll.
try {
	const configDir = dirname(configPath());
	if (existsSync(configDir)) watch(configDir, () => void refresh());
} catch {
	// Polling still covers it.
}

// Quit leaves Claude Desktop and Earpiece running. Only the app's own assertion ends.
process.on("exit", () => releaseAwake());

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
