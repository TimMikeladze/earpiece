// Electrobun has no setting for LSUIElement. Without it the app shows a Dock icon
// and an app menu, which a menu bar app shouldn't have. Runs after build and wrap.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.env.ELECTROBUN_BUILD_DIR;
if (!root || process.env.ELECTROBUN_OS !== "macos") process.exit(0);

function plists(directory: string, depth = 0): string[] {
	if (depth > 4) return [];
	return readdirSync(directory).flatMap((name) => {
		const path = join(directory, name);
		if (name === "Info.plist" && directory.endsWith("Contents")) return [path];
		return statSync(path).isDirectory() ? plists(path, depth + 1) : [];
	});
}

for (const plist of plists(root)) {
	const result = spawnSync("plutil", ["-replace", "LSUIElement", "-bool", "YES", plist], { encoding: "utf8" });
	if (result.status !== 0) {
		console.error(`menu-bar-only: ${plist}: ${result.stderr.trim()}`);
		process.exit(1);
	}
	console.log(`menu-bar-only: LSUIElement set in ${plist}`);
}
