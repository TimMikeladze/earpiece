import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const appSupported = (platform = process.platform, arch = process.arch) => platform === "darwin" && arch === "arm64";

// This file runs from dist/ when installed and from the repo root under bun test.
const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = existsSync(join(here, "package.json")) ? here : dirname(here);

// npm publish stages the desktop build here (desktop/scripts/npm-package.ts).
export const packagedApp = join(packageRoot, "macos", "Earpiece.app");

// EARPIECE_MENU_BAR_APP points at another Earpiece.app, such as a local desktop build.
export function bundledApp(env = process.env): string | undefined {
  const app = env.EARPIECE_MENU_BAR_APP || packagedApp;
  return existsSync(app) ? app : undefined;
}

// An existing copy in /Applications (from the DMG) is replaced in place; otherwise ~/Applications.
export function appTarget() {
  const system = "/Applications/Earpiece.app";
  return existsSync(system) ? system : join(homedir(), "Applications", "Earpiece.app");
}

export function appVersion(app: string) {
  const match = /<key>CFBundleVersion<\/key>\s*<string>([^<]*)<\/string>/.exec(readFileSync(join(app, "Contents", "Info.plist"), "utf8"));
  return match?.[1];
}

// A signed bundle's CDHash covers every file. An unsigned build only has the launcher's
// linker signature, so the build hash Electrobun writes to version.json is compared too.
function identity(app: string) {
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
async function quit(app: string) {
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

export async function installMenuBarApp(options: { source?: string; target?: string; open?: boolean } = {}): Promise<InstallResult> {
  if (!appSupported()) throw new Error("The Earpiece menu bar app runs on Apple Silicon Macs only.");
  const source = options.source ?? bundledApp();
  if (!source) {
    throw new Error("This copy of earpiece doesn't include Earpiece.app. Run: npx earpiece@latest app");
  }
  const target = options.target ?? appTarget();
  const existed = existsSync(target);
  let status: InstallResult["status"] = "unchanged";
  if (!existed || identity(source) !== identity(target)) {
    await quit(target);
    mkdirSync(dirname(target), { recursive: true });
    const stage = `${target}.new-${process.pid}`;
    rmSync(stage, { recursive: true, force: true });
    // ditto keeps the bundle's permissions and signature intact.
    const copy = spawnSync("ditto", [source, stage], { encoding: "utf8" });
    if (copy.status !== 0) throw new Error(`Copying the menu bar app failed: ${copy.stderr.trim()}`);
    rmSync(target, { recursive: true, force: true });
    renameSync(stage, target);
    status = existed ? "updated" : "installed";
  }
  if (options.open) spawnSync("open", [target]);
  return { path: target, version: appVersion(target), status };
}
