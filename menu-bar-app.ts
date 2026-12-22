import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const appSupported = (platform = process.platform, arch = process.arch) => platform === "darwin" && arch === "arm64";

// This file runs from dist/ when installed and from the repo root under bun test.
const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = existsSync(join(here, "package.json")) ? here : dirname(here);

// npm publish writes this (desktop/scripts/npm-package.ts) and uploads the archive it names
// to the GitHub release, so the npm package stays small and only Macs download the app.
export const manifestPath = join(packageRoot, "macos", "app.json");

export interface AppManifest {
  version: string;
  url: string;
  sha256: string;
  size: number;
  // identity() of the published build, to skip the download when it's already installed.
  identity: string;
}

// EARPIECE_APP_MANIFEST points at another app.json.
export function readManifest(path = process.env.EARPIECE_APP_MANIFEST || manifestPath): AppManifest | undefined {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as AppManifest;
  } catch {
    return undefined;
  }
}

// EARPIECE_MENU_BAR_APP points at another Earpiece.app, such as a local desktop build.
export function localApp(env = process.env): string | undefined {
  const app = env.EARPIECE_MENU_BAR_APP;
  return app && existsSync(app) ? app : undefined;
}

export const appAvailable = (env = process.env) => Boolean(localApp(env) || readManifest());

// Downloads and checks the archive, then unpacks it with the system tar (xz is built in).
export const downloadMessage = (manifest: AppManifest) =>
  `Downloading Earpiece.app ${manifest.version} (${Math.round(manifest.size / 1e6)} MB)`;

export async function downloadApp(manifest: AppManifest, directory: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(manifest.url);
  } catch (error) {
    throw new Error(`Downloading Earpiece.app failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw new Error(`Downloading Earpiece.app failed: ${response.status} ${response.statusText} from ${manifest.url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== manifest.sha256) throw new Error(`Earpiece.app from ${manifest.url} doesn't match its checksum.`);
  const archive = join(directory, "Earpiece.app.tar.xz");
  writeFileSync(archive, bytes);
  const unpack = spawnSync("tar", ["-xf", archive, "-C", directory], { encoding: "utf8" });
  if (unpack.status !== 0) throw new Error(`Unpacking Earpiece.app failed: ${unpack.stderr.trim()}`);
  const app = join(directory, "Earpiece.app");
  if (!existsSync(app)) throw new Error(`${manifest.url} doesn't contain Earpiece.app.`);
  return app;
}

// An existing copy in /Applications (from the DMG) is replaced in place; otherwise ~/Applications.
// EARPIECE_APPLICATIONS replaces /Applications, so tests never touch an installed app.
const systemApp = join(process.env.EARPIECE_APPLICATIONS || "/Applications", "Earpiece.app");
const userApp = () => join(homedir(), "Applications", "Earpiece.app");
export const appTarget = () => existsSync(systemApp) ? systemApp : userApp();
export const appTargets = () => [systemApp, userApp()];

export function appBundleId(app: string) {
  try {
    return /<key>CFBundleIdentifier<\/key>\s*<string>([^<]*)<\/string>/.exec(readFileSync(join(app, "Contents", "Info.plist"), "utf8"))?.[1];
  } catch {
    return undefined;
  }
}

export function appVersion(app: string) {
  const match = /<key>CFBundleVersion<\/key>\s*<string>([^<]*)<\/string>/.exec(readFileSync(join(app, "Contents", "Info.plist"), "utf8"));
  return match?.[1];
}

// A signed bundle's CDHash covers every file. An unsigned build only has the launcher's
// linker signature, so the build hash Electrobun writes to version.json is compared too.
export function identity(app: string) {
  const result = spawnSync("codesign", ["-d", "-vvv", app], { encoding: "utf8" });
  const cdhash = /^CDHash=(\w+)/m.exec(result.stderr ?? "")?.[1];
  let build: string | undefined;
  try {
    build = (JSON.parse(readFileSync(join(app, "Contents", "Resources", "version.json"), "utf8")) as { hash?: string }).hash;
  } catch {
    // Not an Electrobun build, or a test fixture.
  }
  return `${cdhash ?? ""}:${build ?? ""}:${appVersion(app) ?? ""}`;
}

const running = (app: string) => spawnSync("pgrep", ["-f", join(app, "Contents", "MacOS") + "/"]).status === 0;

// The app refuses the AppleScript quit event (error -128), so signal its processes directly.
export async function quitApp(app: string) {
  const pattern = join(app, "Contents", "MacOS") + "/";
  if (!running(app)) return;
  spawnSync("pkill", ["-TERM", "-f", pattern]);
  for (let i = 0; i < 20 && running(app); i++) await new Promise((resolve) => setTimeout(resolve, 250));
  if (running(app)) spawnSync("pkill", ["-KILL", "-f", pattern]);
}

export interface InstallResult {
  path: string;
  version?: string;
  status: "installed" | "updated" | "unchanged";
}

export interface InstallOptions {
  source?: string;
  manifest?: AppManifest;
  target?: string;
  open?: boolean;
  onDownload?: (manifest: AppManifest) => void;
}

// Copies source over target unless they're the same build.
async function place(source: string, target: string): Promise<InstallResult["status"]> {
  const existed = existsSync(target);
  if (existed && identity(source) === identity(target)) return "unchanged";
  await quitApp(target);
  mkdirSync(dirname(target), { recursive: true });
  const stage = `${target}.new-${process.pid}`;
  rmSync(stage, { recursive: true, force: true });
  // ditto keeps the bundle's permissions and signature intact.
  const copy = spawnSync("ditto", [source, stage], { encoding: "utf8" });
  if (copy.status !== 0) throw new Error(`Copying the menu bar app failed: ${copy.stderr.trim()}`);
  rmSync(target, { recursive: true, force: true });
  renameSync(stage, target);
  return existed ? "updated" : "installed";
}

export async function installMenuBarApp(options: InstallOptions = {}): Promise<InstallResult> {
  if (!appSupported()) throw new Error("The Earpiece menu bar app runs on Apple Silicon Macs only.");
  const target = options.target ?? appTarget();
  const source = options.source ?? localApp();
  let status: InstallResult["status"];
  if (source) {
    status = await place(source, target);
  } else {
    const manifest = options.manifest ?? readManifest();
    if (!manifest) throw new Error("This copy of earpiece doesn't know where to get Earpiece.app. Run: npx earpiece@latest app");
    if (existsSync(target) && identity(target) === manifest.identity) {
      status = "unchanged";
    } else {
      options.onDownload?.(manifest);
      const directory = mkdtempSync(join(tmpdir(), "earpiece-app-"));
      try {
        status = await place(await downloadApp(manifest, directory), target);
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    }
  }
  if (options.open) spawnSync("open", [target]);
  return { path: target, version: appVersion(target), status };
}
