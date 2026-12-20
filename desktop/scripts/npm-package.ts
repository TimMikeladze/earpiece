// Copies the built app into npm/darwin-arm64 for `npm publish`.
//   bun scripts/npm-package.ts            any valid signature (ad-hoc is fine for a local pack)
//   bun scripts/npm-package.ts --release  requires a notarized Developer ID signature with a stapled ticket
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { rootVersion, versions } from "./version";

const desktop = resolve(import.meta.dir, "..");
const app = join(desktop, "build", "stable-macos-arm64", "Earpiece.app");
const target = join(desktop, "npm", "darwin-arm64", "Earpiece.app");
const release = process.argv.includes("--release");

function run(command: string, args: string[]) {
	const result = spawnSync(command, args, { encoding: "utf8" });
	return { ok: result.status === 0, output: `${result.stdout}${result.stderr}`.trim() };
}

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

if (!existsSync(app)) fail(`${app} is missing. Run bun run build first.`);

const version = rootVersion();
const mismatched = Object.entries(versions()).filter(([, value]) => value !== version);
if (mismatched.length) fail(`Versions differ from ${version}: ${mismatched.map(([path, value]) => `${path} (${value})`).join(", ")}. Run: bun scripts/version.ts sync`);

const verify = run("codesign", ["--verify", "--deep", "--strict", app]);
if (!verify.ok) fail(`The app's signature is invalid:\n${verify.output}`);

if (release) {
	const assess = run("spctl", ["--assess", "--type", "execute", "-vv", app]);
	if (!assess.ok || !assess.output.includes("source=Notarized Developer ID")) {
		fail(`Gatekeeper doesn't accept the app as notarized:\n${assess.output}\nBuild with ELECTROBUN_DEVELOPER_ID and the notarization variables set (see electrobun.config.ts).`);
	}
	const staple = run("xcrun", ["stapler", "validate", app]);
	if (!staple.ok) fail(`The notarization ticket isn't stapled:\n${staple.output}`);
}

rmSync(target, { recursive: true, force: true });
const copy = run("ditto", [app, target]);
if (!copy.ok) fail(copy.output);
console.log(`Staged ${target} (${version}${release ? ", notarized" : ""})`);
