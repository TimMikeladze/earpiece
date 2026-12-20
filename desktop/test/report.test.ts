import { describe, expect, test } from "bun:test";
import { buildReport } from "../src/bun/report";
import { parseJournal } from "../src/bun/activity";
import type { ActivityEntry, LiveTask } from "../src/shared/types";

const entry = (at: string, tool: string, patch: Partial<ActivityEntry> = {}): ActivityEntry => ({
	at, pid: 1, tool, adapter: tool.split("_")[0], readOnly: false, needsApproval: false, confirmed: null, args: {}, outcome: "ok", ms: 5, images: 0, result: "", ...patch,
});
const task = (name: string, startedAt: string, status: string) => ({ id: name, name, startedAt, status, session: { transport: "orca" } }) as unknown as LiveTask;
const session = { id: "s", start: "2026-12-19T20:00:00.000Z", end: "2026-12-19T21:00:00.000Z" };

describe("away report", () => {
	test("sorts calls into approved, screen and not run, inside the session only", () => {
		const journal = [
			entry("2026-12-19T19:59:00.000Z", "orca_send_input", { confirmed: true }),
			entry("2026-12-19T20:10:00.000Z", "orca_send_input", { confirmed: true, args: { task: "pickup-web" } }),
			entry("2026-12-19T20:20:00.000Z", "freefall_observe", { images: 1 }),
			entry("2026-12-19T20:30:00.000Z", "orca_close_tab", { outcome: "refused" }),
			entry("2026-12-19T20:40:00.000Z", "orca_status", { outcome: "invalid", result: "Unknown argument taks." }),
		];
		const tasks = [task("old", "2026-12-18T10:00:00.000Z", "waiting on you"), task("new", "2026-12-19T20:05:00.000Z", "working")];
		const report = buildReport(session, journal, tasks);
		expect(report.calls).toBe(4);
		expect(report.approved.map((i) => i.title)).toEqual(["Send input pickup-web"]);
		expect(report.screen.map((i) => i.title)).toEqual(["Read the screen"]);
		expect(report.notRun.map((i) => i.title)).toEqual(["Close tab waited for approval", "Status refused"]);
		expect(report.waiting.map((t) => t.name)).toEqual(["old"]);
		expect(report.started.map((t) => t.name)).toEqual(["new"]);
		expect(report.all[0].tool).toBe("orca_status");
	});

	test("parseJournal skips lines it can't read", () => {
		const good = JSON.stringify(entry("2026-12-19T20:10:00.000Z", "tasks"));
		expect(parseJournal(`${good}\n{broken\n\n${good}\n`)).toHaveLength(2);
	});
});
