// macOS probes. Each one shells out to a system tool and has a pure parser
// next to it, so the parsers are tested against captured output.
import { spawn } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export interface RunResult {
	ok: boolean;
	code: number | null;
	stdout: string;
	stderr: string;
}

export function run(command: string, args: string[], options: { timeoutMs?: number; env?: NodeJS.ProcessEnv; input?: string } = {}): Promise<RunResult> {
	return new Promise((resolve) => {
		let stdout = "";
		let stderr = "";
		let child;
		try {
			child = spawn(command, args, { env: options.env ?? process.env, stdio: ["pipe", "pipe", "pipe"] });
		} catch (error) {
			resolve({ ok: false, code: null, stdout: "", stderr: String(error) });
			return;
		}
		const timer = setTimeout(() => child.kill("SIGKILL"), options.timeoutMs ?? 10_000);
		child.stdout.on("data", (chunk) => (stdout += chunk));
		child.stderr.on("data", (chunk) => (stderr += chunk));
		child.on("error", (error) => {
			clearTimeout(timer);
			resolve({ ok: false, code: null, stdout, stderr: stderr || error.message });
		});
		child.on("close", (code) => {
			clearTimeout(timer);
			resolve({ ok: code === 0, code, stdout, stderr });
		});
		child.stdin.end(options.input ?? "");
	});
}

export interface SleepAssertion {
	pid: number;
	process: string;
	type: string;
	name: string;
}

const SLEEP_TYPES = new Set(["PreventUserIdleSystemSleep", "NoIdleSleepAssertion", "PreventSystemSleep"]);

// `pmset -g assertions`, the "Listed by owning process" section.
export function parseAssertions(text: string): SleepAssertion[] {
	const pattern = /^\s*pid (\d+)\((.+?)\): \[[^\]]*\] [\d:]+ (\w+) named: "(.*)"/;
	return text.split("\n").flatMap((line) => {
		const match = pattern.exec(line);
		if (!match || !SLEEP_TYPES.has(match[3])) return [];
		return [{ pid: Number(match[1]), process: match[2], type: match[3], name: match[4] }];
	});
}

export interface Power {
	source: "ac" | "battery" | "unknown";
	percent: number | null;
}

// `pmset -g batt`. Desktops print no battery line.
export function parseBattery(text: string): Power {
	const source = /'AC Power'/.test(text) ? "ac" : /'Battery Power'/.test(text) ? "battery" : "unknown";
	const percent = /(\d+)%/.exec(text);
	return { source, percent: percent ? Number(percent[1]) : null };
}

// `ioreg -r -k AppleClamshellState -d 4`. null on a Mac without a lid.
export function parseClamshell(text: string): { closed: boolean; causesSleep: boolean } | null {
	const causes = /"AppleClamshellCausesSleep" = (Yes|No)/.exec(text);
	const state = /"AppleClamshellState" = (Yes|No)/.exec(text);
	if (!causes) return null;
	return { closed: state?.[1] === "Yes", causesSleep: causes[1] === "Yes" };
}

export interface AppProcess {
	pid: number;
	startedAt: Date;
	// The executable inside the bundle.
	path: string;
}

// `ps -axo pid=,lstart=,comm=`. lstart is "Fri Dec 18 16:58:11 2026" in local time.
export function parseAppProcess(text: string, apps: string[]): AppProcess | null {
	for (const line of text.split("\n")) {
		const match = /^\s*(\d+)\s+(\w{3} \w{3}\s+\d+ [\d:]{8} \d{4})\s+(.+)$/.exec(line);
		const path = match?.[3].trim() ?? "";
		if (!match || !apps.some((app) => path.endsWith(`/${app}.app/Contents/MacOS/${app}`))) continue;
		const startedAt = new Date(match[2].replace(/\s+/g, " "));
		if (!Number.isNaN(startedAt.getTime())) return { pid: Number(match[1]), startedAt, path };
	}
	return null;
}

export async function sleepAssertions() {
	const result = await run("pmset", ["-g", "assertions"]);
	return result.ok ? parseAssertions(result.stdout) : [];
}

export async function power() {
	const result = await run("pmset", ["-g", "batt"]);
	return result.ok ? parseBattery(result.stdout) : { source: "unknown" as const, percent: null };
}

export async function clamshell() {
	const result = await run("ioreg", ["-r", "-k", "AppleClamshellState", "-d", "4"]);
	return result.ok ? parseClamshell(result.stdout) : null;
}

// A default route means the Mac has a network path. It sends nothing.
export async function online(): Promise<{ online: boolean; interface: string | null }> {
	const result = await run("route", ["-n", "get", "default"], { timeoutMs: 3000 });
	const name = /interface: (\S+)/.exec(result.stdout);
	return { online: result.ok && Boolean(name), interface: name?.[1] ?? null };
}

// "/Users/me/x" as "~/x", for showing.
export function tilde(path: string, home = homedir()) {
	return path.startsWith(`${home}/`) ? `~/${path.slice(home.length + 1)}` : path;
}

function executable(path: string) {
	try {
		accessSync(path, constants.X_OK);
		return statSync(path).isFile();
	} catch {
		return false;
	}
}

// Looks where the server looks (resolveBin in server.ts): PATH, the usual folders, then
// the login shell. `configured` holds paths from config.yaml and *_BIN variables.
export async function findPrograms(names: string[], configured: Record<string, string> = {}): Promise<Record<string, string | null>> {
	const home = homedir();
	const found: Record<string, string | null> = {};
	const unresolved: string[] = [];
	for (const name of new Set(names)) {
		const wanted = configured[name] ?? name;
		if (wanted.includes("/")) {
			found[name] = executable(wanted) ? wanted : null;
			continue;
		}
		const directories = [...(process.env.PATH ?? "").split(":").filter(Boolean), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", `${home}/.local/bin`, `${home}/bin`, `${home}/.${wanted}/bin`, `${home}/.bun/bin`, `${home}/.cargo/bin`];
		found[name] = directories.map((directory) => join(directory, wanted)).find(executable) ?? null;
		if (!found[name] && /^[\w.+][\w.+-]*$/.test(wanted)) unresolved.push(name);
	}
	if (unresolved.length) {
		const script = unresolved.map((name) => `printf 'earpiece:%s:%s\\n' ${name} "$(command -v -- ${configured[name] ?? name})"`).join("; ");
		const result = await run(process.env.SHELL || "/bin/zsh", ["-lic", script], { timeoutMs: 5_000 });
		for (const match of result.stdout.matchAll(/^earpiece:([^:\n]+):(\/.*)$/gm)) found[match[1]] = match[2];
	}
	return found;
}

const commands = new Map<string, Promise<string | null>>();

// An app opened from Finder has a bare PATH. A command such as npx is found the way the
// login shell finds it, and its folder joins PATH so `#!/usr/bin/env node` works too.
export async function launchable(command: string, env: NodeJS.ProcessEnv): Promise<{ command: string; env: NodeJS.ProcessEnv }> {
	if (command.includes("/")) return { command, env };
	if (!commands.has(command)) commands.set(command, findPrograms([command]).then((found) => found[command]));
	const path = await commands.get(command)!;
	if (!path) {
		// Looked up again next time, in case it gets installed.
		commands.delete(command);
		throw new Error(`${command} isn't installed or isn't on your PATH.`);
	}
	return { command: path, env: { ...env, PATH: `${dirname(path)}:${env.PATH ?? ""}` } };
}
