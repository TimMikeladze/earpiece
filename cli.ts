#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bridgeConfigPath, readBridgeConfig } from "./config.js";
import { probeServer, serverPath } from "./check-config.js";
import { downloadMessage, installMenuBarApp } from "./menu-bar-app.js";
import { packageRoot, setup } from "./setup.js";
import { uninstall } from "./uninstall.js";

const usage = `Usage: earpiece [command] [options]

Commands:
  setup          Install tools, write the config, and register with Claude Desktop (default)
  check [path]   Start Earpiece against a config file and report errors
  serve          Run the MCP server on stdio (what the MCP host runs)
  app            Install the menu bar app to ~/Applications and open it (Apple Silicon Macs)
  uninstall      Remove Earpiece and its registrations, after listing what goes

Setup options:
  --yes          Accept every default and install missing tools without asking
  --no-install   Never run installers
  --freefall     Enable the installed Freefall CLI for screen access and desktop tasks

Uninstall options:
  --yes          Remove without asking and keep your settings
  --purge        Delete your config, voice commands and logs too
`;

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((arg) => arg.startsWith("-")));
const [command = "setup", ...rest] = argv.filter((arg) => !arg.startsWith("-"));

function check(path: string) {
  const result = probeServer(process.execPath, [serverPath], { ...process.env, EARPIECE_CONFIG: path });
  if (!result.ok) {
    console.error(`Config check failed for ${path}\n${result.error}`);
    return 1;
  }
  const commands = Object.keys(readBridgeConfig(path).config.commands ?? {});
  console.log(`Config OK: ${path}`);
  console.log(`Tools: ${result.tools.length}`);
  console.log(`Commands: ${commands.length ? commands.join(", ") : "none"}`);
  return 0;
}

// A typo such as --hlep would otherwise start setup. `serve` ignores what its host passes.
const known = new Set(["--help", "-h", "--version", "-v", "--yes", "-y", "--no-install", "--freefall", "--purge"]);
const unknown = command === "serve" ? undefined : [...flags].find((flag) => !known.has(flag));

if (unknown) {
  console.error(`Unknown option: ${unknown}\n\n${usage}`);
  process.exitCode = 2;
} else if (flags.has("--help") || flags.has("-h") || command === "help") {
  console.log(usage);
} else if (flags.has("--version") || flags.has("-v")) {
  console.log((JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as { version: string }).version);
} else if (command === "setup") {
  const yes = flags.has("--yes") || flags.has("-y");
  try {
    await setup({
      yes,
      interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      allowInstall: !flags.has("--no-install"),
      freefall: flags.has("--freefall"),
    });
  } catch (error) {
    const cancelled = error instanceof Error && (error.name === "AbortError" || /aborted/i.test(error.message));
    console.error(cancelled ? "\nSetup cancelled. Steps already shown as ok were applied; run setup again to continue."
      : `\n${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
} else if (command === "uninstall") {
  try {
    const done = await uninstall({
      yes: flags.has("--yes") || flags.has("-y"),
      purge: flags.has("--purge"),
      interactive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    });
    if (!done) process.exitCode = 1;
  } catch (error) {
    console.error(`\n${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
} else if (command === "check") {
  process.exitCode = check(bridgeConfigPath(rest[0]));
} else if (command === "app") {
  try {
    const app = await installMenuBarApp({ open: true, onDownload: manifest => console.log(downloadMessage(manifest)) });
    const verb = { installed: "Installed", updated: "Updated", unchanged: "Already up to date:" }[app.status];
    console.log(`${verb} ${app.path}${app.version ? ` (${app.version})` : ""}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
} else if (command === "serve") {
  await import("./server.js");
} else {
  console.error(`Unknown command: ${command}\n\n${usage}`);
  process.exitCode = 2;
}
