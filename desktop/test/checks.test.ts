import { describe, expect, test } from "bun:test";
import { awakeHolders, buildChecks, summarize, type Probes } from "../src/bun/checks";
import { AwayTracker } from "../src/bun/state";

const now = new Date("2026-12-19T20:00:00Z");
const probes = (patch: Partial<Probes> = {}): Probes => ({
	assertions: [{ pid: 412, process: "Claude", type: "PreventUserIdleSystemSleep", name: "Electron" }],
	holdingAwake: false,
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
		expect(summarize(checks)).toEqual({ ready: false, summary: "Calls won't get through: Claude Desktop" });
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
});

describe("AwayTracker", () => {
	test("fires once when input resumes after the away threshold", () => {
		const tracker = new AwayTracker(300);
		expect([0, 120, 320, 400].map((idle) => tracker.observe(idle))).toEqual([false, false, false, false]);
		expect(tracker.observe(2)).toBe(true);
		expect(tracker.observe(3)).toBe(false);
	});

	test("short breaks don't count", () => {
		const tracker = new AwayTracker(300);
		tracker.observe(200);
		expect(tracker.observe(1)).toBe(false);
	});
});
