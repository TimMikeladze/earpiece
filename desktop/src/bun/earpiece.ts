// Where Earpiece lives on this Mac, read the same way setup writes it.
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parse } from "yaml";
import { claudeProcess, run } from "./system";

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
	serverPath: string;
	cliPath: string;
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
	const entry = servers.earpiece as { command?: unknown; args?: unknown; env?: unknown } | undefined;
	if (!entry) return { ok: false, reason: "Claude Desktop has no earpiece entry." };
	if (typeof entry.command !== "string" || !Array.isArray(entry.args)) {
		return { ok: false, reason: "The earpiece entry has no command or args." };
	}
	const args = entry.args.map(String);
	const serverPath = args.find((arg) => arg.endsWith("server.js"));
	if (!serverPath) return { ok: false, reason: "The earpiece entry doesn't point at server.js." };
	const env = Object.fromEntries(Object.entries((entry.env ?? {}) as Record<string, unknown>).map(([key, value]) => [key, String(value)]));
	return {
		ok: true,
		registration: {
			command: entry.command,
			args,
			env,
			serverPath,
			cliPath: join(dirname(serverPath), "cli.js"),
			configPath: resolve(expandHome(env.EARPIECE_CONFIG || join(home, "config.yaml"))),
		},
	};
}

export function readRegistration(): RegistrationResult {
	const path = claudeConfigPath();
	if (!existsSync(path)) return { ok: false, reason: "Claude Desktop has no config file yet." };
	const result = parseRegistration(readFileSync(path, "utf8"), earpieceHome());
	if (result.ok) result.registration.problem = missingFile(result.registration);
	return result;
}

export function missingFile({ command, serverPath }: Pick<Registration, "command" | "serverPath">, exists: (path: string) => boolean = existsSync) {
	if (command.startsWith("/") && !exists(command)) return `Node isn't at ${command} anymore.`;
	if (!exists(serverPath)) return `The Earpiece server isn't at ${serverPath} anymore.`;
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
	return existsSync(join(dirname(registration.serverPath), "activity.js"));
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
	const result = await run(registration.command, [registration.cliPath, "check", configPath], {
		timeoutMs: 20_000,
		env: { ...process.env, ...registration.env, EARPIECE_CONFIG: configPath, EARPIECE_ACTIVITY_FILE: "off" },
	});
	return parseCheckOutput(result.ok, result.stdout, result.stderr);
}

export function configModifiedAt(configPath: string): Date | null {
	try {
		return statSync(configPath).mtime;
	} catch {
		return null;
	}
}

export const CLAUDE_BUNDLE_ID = "com.anthropic.claudefordesktop";

export async function openClaude() {
	return run("open", ["-b", CLAUDE_BUNDLE_ID]);
}

export async function restartClaude(): Promise<{ ok: boolean; message: string }> {
	if (await claudeProcess()) {
		await run("osascript", ["-e", `tell application id "${CLAUDE_BUNDLE_ID}" to quit`], { timeoutMs: 15_000 });
		const deadline = Date.now() + 20_000;
		while (Date.now() < deadline && (await claudeProcess())) await Bun.sleep(500);
		if (await claudeProcess()) return { ok: false, message: "Claude Desktop didn't quit. Quit it yourself and open it again." };
	}
	const opened = await openClaude();
	return opened.ok
		? { ok: true, message: "Claude Desktop restarted with the current config." }
		: { ok: false, message: `Couldn't open Claude Desktop: ${opened.stderr.trim()}` };
}
