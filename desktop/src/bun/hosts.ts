// The desktop apps that can start Earpiece: Claude Desktop, and the Codex app, which
// also ships as ChatGPT.app under the same bundle id.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { CheckActionId, HostId } from "../shared/types";
import { earpieceHome, missingFile, parseEntry, readRegistration, type RegistrationResult } from "./earpiece";
import { parseAppProcess, run, type AppProcess } from "./system";

interface HostInfo {
	id: HostId;
	name: string;
	bundleId: string;
	apps: string[];
	open: CheckActionId;
	restart: CheckActionId;
	// What a restart interrupts.
	restartNote: string;
}

export const HOSTS: Record<HostId, HostInfo> = {
	claude: { id: "claude", name: "Claude Desktop", bundleId: "com.anthropic.claudefordesktop", apps: ["Claude"], open: "open-claude", restart: "restart-claude", restartNote: "Open conversations reload." },
	codex: { id: "codex", name: "Codex", bundleId: "com.openai.codex", apps: ["Codex", "ChatGPT"], open: "open-codex", restart: "restart-codex", restartNote: "Running Codex tasks stop." },
};

export interface HostState extends HostInfo {
	registration: RegistrationResult;
	process: AppProcess | null;
}

export function codexConfigPath() {
	return join(process.env.CODEX_HOME || join(homedir(), ".codex"), "config.toml");
}

// Codex keeps its MCP servers in config.toml, shared by the app, the CLI and the IDE extension.
export function parseCodexRegistration(text: string, home: string): RegistrationResult {
	let servers: Record<string, unknown>;
	try {
		servers = (Bun.TOML.parse(text) as { mcp_servers?: Record<string, unknown> }).mcp_servers ?? {};
	} catch {
		return { ok: false, reason: "Codex's config.toml isn't valid TOML." };
	}
	const entry = servers.earpiece as { enabled?: unknown } | undefined;
	if (!entry) return { ok: false, reason: "Codex has no earpiece server." };
	if (entry.enabled === false) return { ok: false, reason: "The earpiece server is turned off in Codex." };
	return parseEntry(entry, home);
}

export function readCodexRegistration(): RegistrationResult {
	const path = codexConfigPath();
	if (!existsSync(path)) return { ok: false, reason: "Codex has no config file yet." };
	const result = parseCodexRegistration(readFileSync(path, "utf8"), earpieceHome());
	if (result.ok) result.registration.problem = missingFile(result.registration);
	return result;
}

export function readHosts(processes: Partial<Record<HostId, AppProcess | null>> = {}): HostState[] {
	return [
		{ ...HOSTS.claude, registration: readRegistration(), process: processes.claude ?? null },
		{ ...HOSTS.codex, registration: readCodexRegistration(), process: processes.codex ?? null },
	];
}

// The host a call would go through: registered, able to start Earpiece and running, in that
// order. Claude Desktop comes first in a tie, and when nothing is registered.
export function pickHost(hosts: HostState[]): HostState {
	const score = ({ registration, process }: HostState) =>
		registration.ok ? 4 + (registration.registration.problem ? 0 : 2) + (process ? 1 : 0) : 0;
	return hosts.reduce((best, host) => (score(host) > score(best) ? host : best));
}

export const isRegistered = (host: HostState) => host.registration.ok;

let chatGptIsCodex: { path: string; codex: Promise<boolean> } | null = null;

// One `ps` for all hosts. An older ChatGPT.app is a different app at the same path, so its bundle id is read.
export async function hostProcesses(): Promise<Record<HostId, AppProcess | null>> {
	const result = await run("ps", ["-axo", "pid=,lstart=,comm="]);
	if (!result.ok) return { claude: null, codex: null };
	const claude = parseAppProcess(result.stdout, HOSTS.claude.apps);
	let codex = parseAppProcess(result.stdout, ["Codex"]);
	const chatGpt = codex ? null : parseAppProcess(result.stdout, ["ChatGPT"]);
	if (chatGpt) {
		const path = chatGpt.path;
		if (chatGptIsCodex?.path !== path) {
			const info = join(path, "..", "..", "Info.plist");
			chatGptIsCodex = { path, codex: run("plutil", ["-extract", "CFBundleIdentifier", "raw", info]).then(({ stdout }) => stdout.trim() === HOSTS.codex.bundleId) };
		}
		if (await chatGptIsCodex.codex) codex = chatGpt;
	}
	return { claude, codex };
}

export async function openHost(id: HostId): Promise<{ ok: boolean; message: string }> {
	const { name, bundleId } = HOSTS[id];
	const opened = await run("open", ["-b", bundleId]);
	return { ok: opened.ok, message: opened.ok ? `Opening ${name}.` : `Couldn't open ${name}: ${opened.stderr.trim()}` };
}

export async function restartHost(id: HostId): Promise<{ ok: boolean; message: string }> {
	const { name, bundleId } = HOSTS[id];
	const running = async () => (await hostProcesses())[id] !== null;
	if (await running()) {
		await run("osascript", ["-e", `tell application id "${bundleId}" to quit`], { timeoutMs: 15_000 });
		const deadline = Date.now() + 20_000;
		while (Date.now() < deadline && (await running())) await Bun.sleep(500);
		if (await running()) return { ok: false, message: `${name} didn't quit. Quit it yourself and open it again.` };
	}
	const opened = await openHost(id);
	return opened.ok ? { ok: true, message: `${name} restarted with the current config.` } : opened;
}
