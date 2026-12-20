// Packs the built app as artifacts/Earpiece-<version>-macos-arm64.tar.xz and writes macos/app.json
// at the repo root, which earpiece's npm package ships and `earpiece app` downloads from.
//   bun scripts/npm-package.ts                     any valid signature (ad-hoc is fine for a local pack)
//   bun scripts/npm-package.ts --release           requires a notarized Developer ID signature with a stapled ticket
//   bun scripts/npm-package.ts --release --upload  also uploads the archive and the DMG to the v<version> GitHub release
// EARPIECE_ALLOW_UNSIGNED=1 skips the signature checks, for shipping before the Developer ID exists.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { type AppManifest, appVersion, identity, manifestPath } from "../../menu-bar-app";
import { rootVersion, versions } from "./version";

const desktop = resolve(import.meta.dir, "..");
const app = join(desktop, "build", "stable-macos-arm64", "Earpiece.app");
const release = process.argv.includes("--release");
const upload = process.argv.includes("--upload");
const repository = "TimMikeladze/earpiece";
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

const name = `Earpiece-${version}-macos-arm64.tar.xz`;
const archive = join(desktop, "artifacts", name);
mkdirSync(dirname(archive), { recursive: true });
// --no-mac-metadata leaves out AppleDouble ._ files; xz is built into the macOS tar.
const pack = run("tar", ["--no-mac-metadata", "-cJf", archive, "-C", dirname(app), "Earpiece.app"]);
if (!pack.ok) fail(pack.output);

const tag = `v${version}`;
const bytes = readFileSync(archive);
const manifest: AppManifest = {
	version,
	url: `https://github.com/${repository}/releases/download/${tag}/${name}`,
	sha256: createHash("sha256").update(bytes).digest("hex"),
	size: statSync(archive).size,
	identity: identity(app),
};

if (upload) {
	if (!run("gh", ["release", "view", tag, "--repo", repository]).ok) {
		const head = run("git", ["rev-parse", "HEAD"]).output;
		const create = run("gh", ["release", "create", tag, "--repo", repository, "--title", tag, "--target", head, "--generate-notes"]);
		if (!create.ok) fail(`Creating the ${tag} release failed:\n${create.output}`);
	}
	const dmg = join(desktop, "artifacts", "macos-arm64-Earpiece.dmg");
	const assets = [archive, ...(existsSync(dmg) ? [dmg] : [])];
	const sent = run("gh", ["release", "upload", tag, ...assets, "--repo", repository, "--clobber"]);
	if (!sent.ok) fail(`Uploading to the ${tag} release failed:\n${sent.output}`);
}

mkdirSync(dirname(manifestPath), { recursive: true });
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Packed ${archive} (${Math.round(manifest.size / 1e6)} MB${release && !unsigned ? ", notarized" : ""})${upload ? `, uploaded to ${tag}` : ""}`);
