import { describe, expect, test } from "bun:test";
import { parseAssertions, parseBattery, parseClamshell, parseAppProcess, findPrograms, tilde } from "../src/bun/system";
import { parseCodexRegistration } from "../src/bun/hosts";
import { parseCheckOutput, parseRegistration } from "../src/bun/earpiece";

describe("macOS probe parsers", () => {
	test("parseAssertions keeps only sleep-preventing assertions", () => {
		const text = `Listed by owning process:
   pid 412(Claude): [0x0000a1b2000194c1] 00:12:03 PreventUserIdleSystemSleep named: "Electron"
   pid 88(sharingd): [0x0000a1b2000194c2] 00:00:04 PreventUserIdleDisplaySleep named: "Handoff"
   pid 9001(caffeinate): [0x0000a1b2000194c3] 00:01:00 PreventSystemSleep named: "caffeinate command-line tool"`;
		expect(parseAssertions(text)).toEqual([
			{ pid: 412, process: "Claude", type: "PreventUserIdleSystemSleep", name: "Electron" },
			{ pid: 9001, process: "caffeinate", type: "PreventSystemSleep", name: "caffeinate command-line tool" },
		]);
	});

	test("parseBattery reads source and percent, and handles desktops", () => {
		expect(parseBattery("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t24%; discharging;")).toEqual({ source: "battery", percent: 24 });
		expect(parseBattery("Now drawing from 'AC Power'\n")).toEqual({ source: "ac", percent: null });
	});

	test("parseClamshell reads whether closing the lid sleeps the Mac", () => {
		expect(parseClamshell('"AppleClamshellState" = No\n"AppleClamshellCausesSleep" = Yes')).toEqual({ closed: false, causesSleep: true });
		expect(parseClamshell("")).toBeNull();
	});

	test("parseAppProcess finds Claude Desktop, not its helpers", () => {
		const text = ` 501 Fri Dec 18 16:58:11 2026     /Applications/Claude.app/Contents/Frameworks/Claude Helper.app/Contents/MacOS/Claude Helper
 412 Fri Dec 18 16:58:10 2026     /Applications/Claude.app/Contents/MacOS/Claude`;
		const found = parseAppProcess(text, ["Claude"]);
		expect(found?.pid).toBe(412);
		expect(found?.startedAt.getFullYear()).toBe(2026);
	});
});

describe("registration", () => {
	test("derives cli.js and the config path from the Claude Desktop entry", () => {
		const text = JSON.stringify({ mcpServers: { earpiece: { command: "/usr/bin/node", args: ["/opt/earpiece/dist/server.js"], env: { EARPIECE_CONFIG: "/tmp/e/config.yaml" } } } });
		const result = parseRegistration(text, "/home/x/.earpiece");
		expect(result.ok && result.registration).toMatchObject({ checkArgs: ["/opt/earpiece/dist/cli.js", "check"], configPath: "/tmp/e/config.yaml" });
	});

	test("reads Codex's config.toml, with the README's npx entry", () => {
		const toml = `model = "x"\n[mcp_servers.other]\nurl = "https://example.com"\n[mcp_servers.earpiece]\ncommand = "npx"\nargs = ["-y", "earpiece", "serve"]\n[mcp_servers.earpiece.env]\nEARPIECE_HOME = "/tmp/e"\n`;
		const result = parseCodexRegistration(toml, "/home/x/.earpiece");
		expect(result.ok && result.registration).toMatchObject({ command: "npx", serverPath: null, checkArgs: ["-y", "earpiece", "check"], configPath: "/tmp/e/config.yaml" });
		expect(parseCodexRegistration(toml.replace("[mcp_servers.earpiece]", "[mcp_servers.earpiece]\nenabled = false"), "/h")).toEqual({ ok: false, reason: "The earpiece server is turned off in Codex." });
		expect(parseCodexRegistration('model = "x"', "/h")).toEqual({ ok: false, reason: "Codex has no earpiece server." });
		expect(parseCodexRegistration("[", "/h").ok).toBe(false);
	});

	test("explains a missing entry", () => {
		expect(parseRegistration('{"mcpServers":{}}', "/h")).toEqual({ ok: false, reason: "Claude Desktop has no earpiece entry." });
		expect(parseRegistration("{", "/h").ok).toBe(false);
	});

	test("parseCheckOutput reads tools and commands, and strips the failure header", () => {
		expect(parseCheckOutput(true, "Tools: 40\nCommands: brief-me, wrap-up\n", "")).toEqual({ ok: true, tools: 40, commands: ["brief-me", "wrap-up"], error: "" });
		expect(parseCheckOutput(false, "", "Config check failed for /x/config.yaml\ncommands.a.tool: unknown tool nope\n").error).toBe("commands.a.tool: unknown tool nope");
		const trace = 'Config check failed for /x/config.yaml\nfile:///e/dist/server.js:143\n    const invalid = ...\n\nError: Invalid command "bad" in config: orca_status does not accept nope.\n    at invalid (file:///e/dist/server.js:143:34)\n';
		expect(parseCheckOutput(false, "", trace).error).toBe('Invalid command "bad" in config: orca_status does not accept nope.');
	});
});

test("tilde shortens only paths inside home", () => {
	expect(tilde("/Users/me/bin/x", "/Users/me")).toBe("~/bin/x");
	expect(tilde("/Users/meg/bin/x", "/Users/me")).toBe("/Users/meg/bin/x");
});

test("findPrograms uses configured paths and reports what's missing", async () => {
	const found = await findPrograms(["sh", "tool", "gone"], { sh: "/bin/sh", tool: "/nope/tool", gone: "/nope/gone" });
	expect(found).toEqual({ sh: "/bin/sh", tool: null, gone: null });
	expect((await findPrograms(["ls"])).ls).toStartWith("/");
});
