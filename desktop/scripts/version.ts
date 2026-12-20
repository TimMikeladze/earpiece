// Keeps the desktop app on earpiece's version.
//   bun desktop/scripts/version.ts sync   copy the root version everywhere (run by `bun run release`)
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const desktop = resolve(import.meta.dir, "..");
const root = resolve(desktop, "..");
export const versionFiles = {
	root: join(root, "package.json"),
	desktop: join(desktop, "package.json"),
	electrobun: join(desktop, "electrobun.config.ts"),
};

export const rootVersion = () => (JSON.parse(readFileSync(versionFiles.root, "utf8")) as { version: string }).version;

// Regex edits keep each file's formatting.
const patterns: [string, RegExp][] = [
	[versionFiles.desktop, /("version":\s*")([^"]*)(")/],
	[versionFiles.electrobun, /(version:\s*")([^"]*)(")/],
];

// Every version that has to match the root package.json, keyed by file.
export function versions(): Record<string, string | undefined> {
	return Object.fromEntries(patterns.map(([path, pattern]) => [path, pattern.exec(readFileSync(path, "utf8"))?.[2]]));
}

function sync() {
	const version = rootVersion();
	for (const [path, pattern] of patterns) {
		const text = readFileSync(path, "utf8");
		if (!pattern.test(text)) throw new Error(`No version found in ${path}`);
		writeFileSync(path, text.replace(pattern, `$1${version}$3`));
	}
	console.log(`Synced ${version}`);
}

if (import.meta.main) {
	if (process.argv[2] === "sync") sync();
	else {
		console.error("Usage: bun desktop/scripts/version.ts sync");
		process.exit(2);
	}
}
