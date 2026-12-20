import { expect, test } from "bun:test";
import { parseJournal } from "../src/bun/activity";

test("parseJournal skips lines it can't read", () => {
	const good = JSON.stringify({ at: "2026-12-19T20:10:00.000Z", tool: "tasks" });
	expect(parseJournal(`${good}\n{broken\n\n${good}\n`)).toHaveLength(2);
});
