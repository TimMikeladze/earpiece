import { describe, expect, test } from "bun:test";
import { awakeHolders, buildChecks, needsRestart, summarize, type Probes } from "../src/bun/checks";

const now = new Date("2026-12-19T20:00:00Z");
const probes = (patch: Partial<Probes> = {}): Probes => ({
	assertions: [{ pid: 412, process: "Claude", type: "PreventUserIdleSystemSleep", name: "Electron" }],
	power: { source: "ac", percent: 80 },
	clamshell: { closed: false, causesSleep: false },
	network: { online: true, interface: "en0" },
	claude: { pid: 412, startedAt: new Date("2026-12-19T19:00:00Z") },
	registration: { ok: true, registration: { command: "node", args: [], env: {}, serverPath: "/e/server.js", cliPath: "/e/cli.js", configPath: "/e/config.yaml" } },
	configCheck: { ok: true, tools: 40, commands: [], error: "" },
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
		const checks = buildChecks(probes({ claude: null }));
		expect(checks.find((c) => c.id === "claude")).toMatchObject({ state: "fail", action: { id: "open-claude" } });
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
		const registration = probes().registration;
		if (!registration.ok) throw new Error("expected a registration");
		const broken = probes({ registration: { ok: true, registration: { ...registration.registration, problem: "Node isn't at /old/node anymore." } } });
		expect(byId(broken).registered).toMatchObject({ state: "fail", problem: "Earpiece can't start", action: { id: "run-setup" } });
		expect(byId(broken).config.state).toBe("warn");
	});

	test("no restart is offered into a config with an error", () => {
		const edited = { configModified: new Date("2026-12-19T19:30:00Z") };
		const bad = probes({ ...edited, configCheck: { ok: false, tools: null, commands: [], error: "Invalid YAML in /e/config.yaml: Bad indent at line 3:\n  code" } });
		expect(needsRestart(bad)).toBe(false);
		expect(byId(bad).applied).toMatchObject({ state: "warn" });
		expect(byId(bad).applied.action).toBeUndefined();
		expect(byId(bad).config.detail).toBe("Invalid YAML in config.yaml: Bad indent at line 3.");
		expect(needsRestart(probes(edited))).toBe(true);
	});
});
