import { describe, expect, test } from "bun:test";
import { awakeHolders, buildChecks, hostToRestart, summarize, type Probes } from "../src/bun/checks";
import { HOSTS, pickHost, type HostState } from "../src/bun/hosts";

const now = new Date("2026-12-19T20:00:00Z");
const started = (at: string) => ({ pid: 412, startedAt: new Date(at), path: "" });
const entry = { command: "node", args: ["/e/server.js"], env: {}, serverPath: "/e/server.js", checkArgs: ["/e/cli.js", "check"], configPath: "/e/config.yaml" };
const npx = { ...entry, command: "npx", args: ["-y", "earpiece", "serve"], serverPath: null, checkArgs: ["-y", "earpiece", "check"] };
const claude = (patch: Partial<HostState> = {}): HostState => ({ ...HOSTS.claude, registration: { ok: true, registration: entry }, process: started("2026-12-19T19:00:00Z"), ...patch });
const codex = (patch: Partial<HostState> = {}): HostState => ({ ...HOSTS.codex, registration: { ok: true, registration: npx }, process: started("2026-12-19T19:00:00Z"), ...patch });
const noClaude = claude({ registration: { ok: false, reason: "Claude Desktop has no earpiece entry." }, process: null });
const noCodex = codex({ registration: { ok: false, reason: "Codex has no config file yet." }, process: null });
const probes = (patch: Partial<Probes> = {}): Probes => ({
	assertions: [{ pid: 412, process: "Claude", type: "PreventUserIdleSystemSleep", name: "Electron" }],
	power: { source: "ac", percent: 80 },
	clamshell: { closed: false, causesSleep: false },
	network: { online: true, interface: "en0" },
	hosts: [claude(), noCodex],
	configCheck: { ok: true, tools: 40, commands: [], error: "" },
	launcherVersion: null,
	latestVersion: null,
	configModified: new Date("2026-12-19T18:00:00Z"),
	lastCall: null,
	journal: "/e/activity.jsonl",
	journalSupported: true,
	now,
	...patch,
});
const byId = (p: Probes) => Object.fromEntries(buildChecks(p).map((check) => [check.id, check]));

describe("checks", () => {
	test("Claude Desktop not running blocks calls", () => {
		const checks = buildChecks(probes({ hosts: [claude({ process: null }), noCodex] }));
		expect(checks.find((c) => c.id === "host")).toMatchObject({ state: "fail", action: { id: "open-claude" } });
		expect(summarize(checks)).toEqual({ ready: false, summary: "Claude Desktop isn't running" });
	});

	test("a config edited after Claude started offers a restart with a confirm", () => {
		const applied = byId(probes({ configModified: new Date("2026-12-19T19:30:00Z") })).applied;
		expect(applied).toMatchObject({ state: "warn", action: { id: "restart-claude", confirm: "Restart now? Open conversations reload." } });
	});

	test("a lid that sleeps the Mac warns but doesn't block", () => {
		const checks = buildChecks(probes({ clamshell: { closed: false, causesSleep: true }, lastCall: { at: now.toISOString() } as Probes["lastCall"] }));
		expect(checks.find((c) => c.id === "power")?.state).toBe("warn");
		expect(summarize(checks)).toEqual({ ready: true, summary: "Calls get through, 1 thing to check" });
	});

	test("an old installed server asks for setup instead of a test call", () => {
		expect(byId(probes({ journalSupported: false }))["last-call"]).toMatchObject({ state: "warn", action: { id: "run-setup" } });
	});

	test("awakeHolders names apps, not system daemons", () => {
		const a = (process: string) => ({ pid: 1, process, type: "PreventUserIdleSystemSleep", name: "" });
		expect(awakeHolders([a("sharingd"), a("powerd"), a("Claude"), a("Hammerspoon"), a("Claude")])).toEqual(["Claude Desktop", "Hammerspoon"]);
	});

	test("a missing Node binary or server points at setup, not at config.yaml", () => {
		const broken = probes({ hosts: [claude({ registration: { ok: true, registration: { ...entry, problem: "Node isn't at /old/node anymore." } } }), noCodex] });
		expect(byId(broken).registered).toMatchObject({ state: "fail", problem: "Earpiece can't start", action: { id: "run-setup" } });
		expect(byId(broken).config.state).toBe("warn");
	});

	test("no restart is offered into a config with an error", () => {
		const edited = { configModified: new Date("2026-12-19T19:30:00Z") };
		const bad = probes({ ...edited, configCheck: { ok: false, tools: null, commands: [], error: "Invalid YAML in /e/config.yaml: Bad indent at line 3:\n  code" } });
		expect(hostToRestart(bad)).toBeNull();
		expect(byId(bad).applied).toMatchObject({ state: "warn" });
		expect(byId(bad).applied.action).toBeUndefined();
		expect(byId(bad).config.detail).toBe("Invalid YAML in config.yaml: Bad indent at line 3.");
		expect(hostToRestart(probes(edited))?.id).toBe("claude");
	});
});

describe("Codex as the host", () => {
	test("calls get through with only Codex registered and running", () => {
		const p = probes({ hosts: [noClaude, codex()], lastCall: { at: now.toISOString() } as Probes["lastCall"] });
		expect(summarize(buildChecks(p))).toEqual({ ready: true, summary: "Calls get through" });
		expect(byId(p).host).toMatchObject({ label: "Codex", state: "ok" });
		expect(byId(p).registered.detail).toBe("In Codex: npx -y earpiece serve");
	});

	test("an old npx copy says to use @latest, and one with @latest only needs a restart", () => {
		const old = { launcherVersion: "0.1.0", latestVersion: "0.4.1" };
		expect(byId(probes({ hosts: [noClaude, codex()], ...old })).registered).toMatchObject({ state: "warn", detail: "Codex runs Earpiece 0.1.0, and 0.4.1 is out. npx keeps the version it downloaded first. In Codex's settings, change the argument earpiece to earpiece@latest.", action: { id: "open-codex" } });
		const pinned = codex({ registration: { ok: true, registration: { ...npx, args: ["-y", "earpiece@latest", "serve"] } } });
		expect(byId(probes({ hosts: [noClaude, pinned], ...old })).registered.detail).toEndWith("Restart Codex to update it.");
		expect(byId(probes({ hosts: [noClaude, codex()], launcherVersion: "0.4.1", latestVersion: "0.4.1" })).registered.state).toBe("ok");
	});

	test("a closed Codex offers to open Codex, and its restart says what stops", () => {
		expect(byId(probes({ hosts: [noClaude, codex({ process: null })] })).host).toMatchObject({ state: "fail", problem: "Codex isn't running", action: { id: "open-codex" } });
		const edited = probes({ hosts: [noClaude, codex()], configModified: new Date("2026-12-19T19:30:00Z") });
		expect(byId(edited).applied.action).toEqual({ id: "restart-codex", label: "Restart Codex…", confirm: "Restart now? Running Codex tasks stop." });
	});

	test("with both registered, one running is enough and it's the one used", () => {
		const hosts = [claude({ process: null }), codex()];
		expect(pickHost(hosts).id).toBe("codex");
		expect(byId(probes({ hosts })).host.state).toBe("ok");
		expect(byId(probes({ hosts: [claude({ process: null }), codex({ process: null })] })).host.problem).toBe("Neither Claude Desktop nor Codex is running");
		expect(pickHost([claude(), codex()]).id).toBe("claude");
	});

	test("a running host that can't start Earpiece doesn't count", () => {
		const broken = claude({ registration: { ok: true, registration: { ...entry, problem: "Gone." } } });
		expect(byId(probes({ hosts: [broken, codex({ process: null })] })).host).toMatchObject({ state: "fail", problem: "Codex isn't running" });
	});

	test("the host started before the edit is the one to restart", () => {
		const hosts = [claude({ process: started("2026-12-19T19:45:00Z") }), codex()];
		expect(hostToRestart(probes({ hosts, configModified: new Date("2026-12-19T19:30:00Z") }))?.id).toBe("codex");
	});

	test("nothing registered names both apps when Codex is set up here", () => {
		expect(byId(probes({ hosts: [noClaude, noCodex] })).registered.detail).toBe("Claude Desktop has no earpiece entry. Run setup for Claude Desktop.");
		const withCodex = codex({ registration: { ok: false, reason: "Codex has no earpiece server." } });
		expect(byId(probes({ hosts: [noClaude, withCodex] })).registered.detail).toBe("Claude Desktop has no earpiece entry. Codex has no earpiece server. Run setup for Claude Desktop, or add the server in Codex's settings.");
	});
});
