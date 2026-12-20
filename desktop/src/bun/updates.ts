// Compares the installed server and app with the newest earpiece on npm.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { UpdateInfo } from "../shared/types";

export const LATEST_URL = "https://registry.npmjs.org/earpiece/latest";

function parse(version: string) {
	const [core, pre] = version.trim().replace(/^v/, "").split("-", 2);
	return { parts: core.split(".").map((part) => Number.parseInt(part, 10) || 0), pre: pre ?? null };
}

// Semver order. A prerelease (0.2.0-beta.1) sorts before its release.
export function compareVersions(a: string, b: string): number {
	const x = parse(a);
	const y = parse(b);
	for (let i = 0; i < 3; i++) {
		const diff = (x.parts[i] ?? 0) - (y.parts[i] ?? 0);
		if (diff) return Math.sign(diff);
	}
	if (x.pre === y.pre) return 0;
	if (x.pre === null) return 1;
	if (y.pre === null) return -1;
	return Math.sign(x.pre.localeCompare(y.pre, "en", { numeric: true }));
}

function readVersion(path: string): string | null {
	try {
		const version = (JSON.parse(readFileSync(path, "utf8")) as { version?: unknown }).version;
		return typeof version === "string" ? version : null;
	} catch {
		return null;
	}
}

// Setup copies the package to ~/.earpiece/app, so package.json sits one level above dist/server.js.
export function serverVersion(serverPath: string) {
	return readVersion(join(dirname(dirname(serverPath)), "package.json"));
}

// process.execPath is <App>.app/Contents/MacOS/bun; Electrobun writes version.json into Resources.
export function appVersion(execPath = process.execPath) {
	return readVersion(resolve(dirname(execPath), "..", "Resources", "version.json"));
}

// null when nothing installed is behind npm.
export function updateInfo(latest: string | null, server: string | null, app: string | null): UpdateInfo | null {
	if (!latest) return null;
	const behind = [server, app].some((version) => version !== null && compareVersions(version, latest) < 0);
	return behind ? { latest, server, app } : null;
}

// EARPIECE_UPDATE_URL=off turns the check off; any other value replaces the registry URL.
// Sends no headers beyond the runtime's defaults. Returns null on any failure.
export async function fetchLatest(url = process.env.EARPIECE_UPDATE_URL || LATEST_URL, fetcher: typeof fetch = fetch): Promise<string | null> {
	if (url === "off") return null;
	try {
		const response = await fetcher(url, { signal: AbortSignal.timeout(10_000) });
		if (!response.ok) return null;
		const version = ((await response.json()) as { version?: unknown }).version;
		return typeof version === "string" && /^\d+\.\d+\.\d+/.test(version) ? version : null;
	} catch {
		return null;
	}
}
