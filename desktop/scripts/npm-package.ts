// Copies the built app to macos/Earpiece.app at the repo root, which earpiece's npm package ships.
//   bun scripts/npm-package.ts            any valid signature (ad-hoc is fine for a local pack)
//   bun scripts/npm-package.ts --release  requires a notarized Developer ID signature with a stapled ticket
// EARPIECE_ALLOW_UNSIGNED=1 skips the signature checks, for shipping before the Developer ID exists.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { appVersion, packagedApp } from "../../menu-bar-app";
import { rootVersion, versions } from "./version";

const desktop = resolve(import.meta.dir, "..");
const app = join(desktop, "build", "stable-macos-arm64", "Earpiece.app");
const release = process.argv.includes("--release");
const unsigned = process.env.EARPIECE_ALLOW_UNSIGNED === "1";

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
const built = appVersion(app);
if (built !== version) fail(`${app} is version ${built}, not ${version}. Run bun run build again.`);

if (unsigned) {
	console.warn("EARPIECE_ALLOW_UNSIGNED=1: skipping the signature checks.");
} else {
	const verify = run("codesign", ["--verify", "--deep", "--strict", app]);
	if (!verify.ok) fail(`The app's signature is invalid:\n${verify.output}\nSet EARPIECE_ALLOW_UNSIGNED=1 to ship it anyway.`);
	if (release) {
		const assess = run("spctl", ["--assess", "--type", "execute", "-vv", app]);
		if (!assess.ok || !assess.output.includes("source=Notarized Developer ID")) {
			fail(`Gatekeeper doesn't accept the app as notarized:\n${assess.output}\nBuild with ELECTROBUN_DEVELOPER_ID and the notarization variables set (see electrobun.config.ts), or set EARPIECE_ALLOW_UNSIGNED=1 to ship it anyway.`);
		}
		const staple = run("xcrun", ["stapler", "validate", app]);
		if (!staple.ok) fail(`The notarization ticket isn't stapled:\n${staple.output}`);
	}
}

rmSync(packagedApp, { recursive: true, force: true });
mkdirSync(dirname(packagedApp), { recursive: true });
const copy = run("ditto", [app, packagedApp]);
if (!copy.ok) fail(copy.output);
console.log(`Staged ${packagedApp} (${version}${release && !unsigned ? ", notarized" : ""})`);
