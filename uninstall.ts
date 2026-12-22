import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, rmdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { bridgeConfigPath, bridgeHome } from "./config.js";
import { appBundleId, appTargets, quitApp } from "./menu-bar-app.js";
import { bold, dim, green, Prompter, yellow, type PromptOptions } from "./prompt.js";
import {
  appDirectory, desktopConfigPath, findExecutable, readDesktopConfig, restartClaude, serverNames, writeDesktopConfig,
} from "./setup.js";

export interface UninstallOptions extends PromptOptions {
  /** Delete the config, task records and logs too. */
  purge: boolean;
}

interface Step {
  label: string;
  path: string;
  run: () => void | Promise<void>;
}

// What Earpiece writes in its home folder. Anything else there was put there by someone else and stays.
const DATA = /^(config\.yaml|tasks\.yaml|desktop\.json|activity(\.1)?\.jsonl|tasks\.yaml\.lock.*|\.config\.desktop-.*)$/;

const tilde = (path: string) => path.startsWith(homedir() + "/") ? "~" + path.slice(homedir().length) : path;

function dataFiles() {
  const home = bridgeHome();
  return existsSync(home) ? readdirSync(home).filter((name) => DATA.test(name)).map((name) => join(home, name)) : [];
}

function skillLink(): string | undefined {
  const link = join(homedir(), ".claude", "skills", "earpiece");
  try {
    // A copy someone made by hand is a directory, not a link, and stays.
    const target = lstatSync(link).isSymbolicLink() ? resolve(dirname(link), readlinkSync(link)) : "";
    return basename(target) === "earpiece" && basename(dirname(target)) === "skills" ? link : undefined;
  } catch {
    return undefined;
  }
}

const codexConfigPath = () => join(process.env.CODEX_HOME || join(homedir(), ".codex"), "config.toml");
function inCodex() {
  try {
    return /^\s*\[\s*mcp_servers\s*\.\s*"?earpiece"?\s*\]/m.test(readFileSync(codexConfigPath(), "utf8"));
  } catch {
    return false;
  }
}

function plan(manual: string[]): Step[] {
  const steps: Step[] = [];
  const desktopPath = desktopConfigPath();
  // Throws on a config it can't parse, before anything is removed.
  const desktop = readDesktopConfig(desktopPath);
  const names = serverNames.filter((name) => desktop.servers[name] !== undefined);
  if (names.length) {
    steps.push({ label: "Claude Desktop entry", path: desktopPath, run: () => {
      for (const name of names) delete desktop.servers[name];
      writeDesktopConfig(desktopPath, desktop);
    } });
  }
  if (inCodex()) {
    const codex = findExecutable("codex");
    if (codex) {
      steps.push({ label: "Codex server", path: codexConfigPath(), run: () => {
        const result = spawnSync(codex, ["mcp", "remove", "earpiece"], { encoding: "utf8" });
        if (result.status !== 0) throw new Error(`codex mcp remove earpiece failed: ${(result.stderr || result.stdout).trim()}`);
      } });
    } else manual.push(`Remove the earpiece server in Codex's settings (${tilde(codexConfigPath())}).`);
  }
  const link = skillLink();
  if (link) steps.push({ label: "Skill link", path: link, run: () => rmSync(link) });
  for (const app of appTargets()) {
    if (!existsSync(app) || appBundleId(app) !== "dev.earpiece.desktop") continue;
    steps.push({ label: "Menu bar app", path: app, run: async () => {
      await quitApp(app);
      removeLoginItem();
      rmSync(app, { recursive: true, force: true });
    } });
  }
  const installed = appDirectory();
  if (existsSync(installed)) steps.push({ label: "Installed copy", path: installed, run: () => rmSync(installed, { recursive: true, force: true }) });
  return steps;
}

// Only when the app added one, since macOS asks for permission to change login items.
function removeLoginItem() {
  try {
    if (!(JSON.parse(readFileSync(join(bridgeHome(), "desktop.json"), "utf8")) as { launchAtLogin?: boolean }).launchAtLogin) return;
  } catch {
    return;
  }
  spawnSync("osascript", ["-e", 'tell application "System Events" to delete (every login item whose name is "Earpiece")']);
}

/** Returns false when nothing was removed because nobody confirmed. */
export async function uninstall(options: UninstallOptions): Promise<boolean> {
  const prompt = new Prompter(options);
  try {
    const manual: string[] = [];
    const steps = plan(manual);
    const data = dataFiles();
    const registered = readDesktopConfig(desktopConfigPath()).existing?.env?.EARPIECE_CONFIG;
    const elsewhere = registered && dirname(bridgeConfigPath(registered)) !== bridgeHome() ? bridgeConfigPath(registered) : undefined;

    console.log(bold("Earpiece uninstall"));
    if (!steps.length && !data.length) {
      console.log("Nothing to remove.");
      for (const line of manual) console.log(yellow(line));
      return true;
    }
    if (steps.length) {
      console.log("\nRemoves:");
      for (const { label, path } of steps) console.log(`  ${label.padEnd(21)} ${dim(tilde(path))}`);
    }
    if (data.length) {
      console.log(options.purge ? "\nAlso deletes your settings:" : "\nYour settings:");
      for (const path of data) console.log(`  ${dim(tilde(path))}`);
    }
    if (!options.yes && !options.interactive) {
      console.log(`\nNothing was removed. Run again with --yes${data.length ? ", and --purge to delete your settings too" : ""}.`);
      return false;
    }
    console.log("");
    if (steps.length && !await prompt.confirm("Remove Earpiece?", { initial: false })) {
      console.log("Nothing was removed.");
      return false;
    }
    // --yes answers every prompt with yes, so it never reaches this one: deleting settings takes --purge.
    const purge = data.length > 0 && (options.purge ||
      (!options.yes && await prompt.confirm("Delete your voice commands, config and logs too?", { initial: false })));

    for (const { label, run } of steps) {
      await run();
      console.log(`  ${green("removed")}  ${label}`);
    }
    if (purge) {
      for (const path of data) rmSync(path, { recursive: true, force: true });
      console.log(`  ${green("removed")}  Settings`);
    }
    // Only when it's empty.
    try { rmdirSync(bridgeHome()); } catch { /* Kept files are still in it. */ }

    if (data.length && !purge) console.log(`\nKept your settings in ${tilde(bridgeHome())}. Setup uses them if you install again.`);
    if (elsewhere && existsSync(elsewhere)) console.log(`Kept ${tilde(elsewhere)}.`);
    for (const line of manual) console.log(yellow(line));
    const restarted = !options.yes && steps.some(({ label }) => label === "Claude Desktop entry") &&
      await restartClaude(prompt, "Restart Claude Desktop now to unload Earpiece?");
    console.log(`\n${green("Done.")} ${restarted ? "Claude Desktop restarted." : "Restart your desktop agent to unload Earpiece."} Agents it started keep running.`);
    return true;
  } finally {
    prompt.close();
  }
}
