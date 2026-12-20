// Keeps the desktop app, its npm package and earpiece on one version.
//   bun desktop/scripts/version.ts sync             copy the root version everywhere (run by `bun run release`)
//   bun desktop/scripts/version.ts check-published  fail unless earpiece-darwin-arm64 at that version is on npm
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const desktop = resolve(import.meta.dir, "..");
const root = resolve(desktop, "..");
export const versionFiles = {
	root: join(root, "package.json"),
	desktop: join(desktop, "package.json"),
	platform: join(desktop, "npm", "darwin-arm64", "package.json"),
	electrobun: join(desktop, "electrobun.config.ts"),
};

export const rootVersion = () => (JSON.parse(readFileSync(versionFiles.root, "utf8")) as { version: string }).version;

// Regex edits keep each file's formatting.
const patterns: [string, RegExp][] = [
	[versionFiles.desktop, /("version":\s*")([^"]*)(")/],
	[versionFiles.platform, /("version":\s*")([^"]*)(")/],
	[versionFiles.electrobun, /(version:\s*")([^"]*)(")/],
	[versionFiles.root, /("earpiece-darwin-arm64":\s*")([^"]*)(")/],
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

function checkPublished() {
	const version = rootVersion();
	const result = spawnSync("npm", ["view", `earpiece-darwin-arm64@${version}`, "version"], { encoding: "utf8" });
	if (result.stdout.trim() !== version) {
		console.error(`earpiece-darwin-arm64@${version} isn't on npm. Publish it first: cd desktop && bun run npm:publish`);
		process.exit(1);
	}
}

if (import.meta.main) {
	const command = process.argv[2];
	if (command === "sync") sync();
	else if (command === "check-published") checkPublished();
	else {
		console.error("Usage: bun desktop/scripts/version.ts sync|check-published");
		process.exit(2);
	}
}
