// Where Earpiece lives on this Mac, read the same way setup writes it.
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parse } from "yaml";
import { launchable, run } from "./system";

const expandHome = (path: string) => (path.startsWith("~/") ? join(homedir(), path.slice(2)) : path);

export function earpieceHome(env = process.env) {
	return resolve(expandHome(env.EARPIECE_HOME || join(homedir(), ".earpiece")));
}

// EARPIECE_CLAUDE_CONFIG points the app at another registration file, for testing.
export function claudeConfigPath() {
	return process.env.EARPIECE_CLAUDE_CONFIG || join(homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
}

export interface Registration {
	command: string;
	args: string[];
	env: Record<string, string>;
	// null when the host runs a launcher such as `npx -y earpiece serve`.
	serverPath: string | null;
	// Arguments for `earpiece check`, before the config path.
	checkArgs: string[];
	configPath: string;
	// Set when a file the registration points at is gone, for example after a Node upgrade.
	problem?: string;
}

export type RegistrationResult =
	| { ok: true; registration: Registration }
	| { ok: false; reason: string };

export function parseRegistration(text: string, home: string): RegistrationResult {
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		return { ok: false, reason: "claude_desktop_config.json isn't valid JSON." };
	}
	const servers = (parsed as { mcpServers?: Record<string, unknown> }).mcpServers ?? {};
	if (!servers.earpiece) return { ok: false, reason: "Claude Desktop has no earpiece entry." };
	return parseEntry(servers.earpiece, home);
}

// Setup registers `node <install>/dist/server.js`. By hand it's usually `npx -y earpiece serve`.
export function parseEntry(raw: unknown, home: string): RegistrationResult {
	const entry = raw as { command?: unknown; args?: unknown; env?: unknown };
	if (typeof entry.command !== "string" || !Array.isArray(entry.args)) {
		return { ok: false, reason: "The earpiece entry has no command or args." };
	}
	const args = entry.args.map(String);
	const script = args.find((arg) => arg.endsWith("server.js"));
	const serve = args.lastIndexOf("serve");
	if (!script && serve === -1) return { ok: false, reason: "The earpiece entry doesn't run server.js or earpiece serve." };
	const env = Object.fromEntries(Object.entries((entry.env ?? {}) as Record<string, unknown>).map(([key, value]) => [key, String(value)]));
	return {
		ok: true,
		registration: {
			command: entry.command,
			args,
			env,
			serverPath: script ?? null,
			checkArgs: script ? [join(dirname(script), "cli.js"), "check"] : [...args.slice(0, serve), "check"],
			configPath: resolve(expandHome(env.EARPIECE_CONFIG || join(expandHome(env.EARPIECE_HOME || home), "config.yaml"))),
		},
	};
}

// How the entry starts Earpiece, for showing.
export const launchLine = ({ command, args, serverPath }: Registration) => serverPath ?? [command, ...args].join(" ");

export function readRegistration(): RegistrationResult {
	const path = claudeConfigPath();
	if (!existsSync(path)) return { ok: false, reason: "Claude Desktop has no config file yet." };
	const result = parseRegistration(readFileSync(path, "utf8"), earpieceHome());
	if (result.ok) result.registration.problem = missingFile(result.registration);
	return result;
}

export function missingFile({ command, serverPath }: Pick<Registration, "command" | "serverPath">, exists: (path: string) => boolean = existsSync) {
	if (command.startsWith("/") && !exists(command)) return `Node isn't at ${command} anymore.`;
	if (serverPath && !exists(serverPath)) return `The Earpiece server isn't at ${serverPath} anymore.`;
	return undefined;
}

// Mirrors config.ts in the server: activityFile, then EARPIECE_ACTIVITY_FILE, then the default.
export function activityPath(configPath: string, env: Record<string, string> = {}): string | null {
	const override = env.EARPIECE_ACTIVITY_FILE?.trim();
	if (override) return override === "off" ? null : resolve(expandHome(override));
	try {
		const config = parse(readFileSync(configPath, "utf8")) as { activityFile?: string | false } | null;
		if (config?.activityFile === false) return null;
		if (typeof config?.activityFile === "string") return resolve(dirname(configPath), expandHome(config.activityFile));
	} catch {
		// A missing or broken config still uses the default journal.
	}
	return join(earpieceHome({ ...process.env, ...env }), "activity.jsonl");
}

// Servers from before the journal have no activity.js next to server.js.
export function writesJournal(registration: Registration) {
	return registration.serverPath === null || existsSync(join(dirname(registration.serverPath), "activity.js"));
}

export function tasksPath(configPath: string): string {
	try {
		const config = parse(readFileSync(configPath, "utf8")) as { stateFile?: string } | null;
		if (typeof config?.stateFile === "string") return resolve(dirname(configPath), expandHome(config.stateFile));
	} catch {
		// Falls through to the default.
	}
	return join(earpieceHome(), "tasks.yaml");
}

export interface ConfigCheck {
	ok: boolean;
	tools: number | null;
	commands: string[];
	error: string;
}

// A thrown error prints a stack trace after the header. Keep only its message.
function checkError(text: string) {
	const thrown = /^\w*Error: (.+)$/m.exec(text);
	return thrown ? thrown[1] : text.replace(/^Config check failed for [^\n]+\n/, "");
}

// Parses the output of `earpiece check`.
export function parseCheckOutput(ok: boolean, stdout: string, stderr: string): ConfigCheck {
	const tools = /Tools: (\d+)/.exec(stdout);
	const commands = /Commands: (.+)/.exec(stdout)?.[1];
	return {
		ok,
		tools: tools ? Number(tools[1]) : null,
		commands: !commands || commands === "none" ? [] : commands.split(", "),
		error: ok ? "" : checkError((stderr || stdout).trim()),
	};
}

export async function checkConfig(registration: Registration, configPath = registration.configPath): Promise<ConfigCheck> {
	try {
		const { command, env } = await launchable(registration.command, { ...process.env, ...registration.env, EARPIECE_CONFIG: configPath, EARPIECE_ACTIVITY_FILE: "off" });
		// npx may download the package the first time.
		const result = await run(command, [...registration.checkArgs, configPath], { timeoutMs: registration.serverPath ? 20_000 : 45_000, env });
		return parseCheckOutput(result.ok, result.stdout, result.stderr);
	} catch (error) {
		return { ok: false, tools: null, commands: [], error: error instanceof Error ? error.message : String(error) };
	}
}

// The version behind a launcher such as `npx -y earpiece serve`, which has no installed package to read.
export async function launcherVersion(registration: Registration): Promise<string | null> {
	try {
		const { command, env } = await launchable(registration.command, { ...process.env, ...registration.env });
		const result = await run(command, [...registration.checkArgs.slice(0, -1), "--version"], { timeoutMs: 45_000, env });
		return result.ok ? /^\d+\.\d+\.\d+\S*$/m.exec(result.stdout)?.[0] ?? null : null;
	} catch {
		return null;
	}
}

export function configModifiedAt(configPath: string): Date | null {
	try {
		return statSync(configPath).mtime;
	} catch {
		return null;
	}
}
