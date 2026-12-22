import { appendFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "bun:test";
import { parseJournal, readJournal } from "../src/bun/activity";

const line = (tool: string, minute: number) => `${JSON.stringify({ at: `2026-12-19T20:${minute}:00.000Z`, tool })}\n`;

test("parseJournal skips lines it can't read", () => {
	const good = line("tasks", 10);
	expect(parseJournal(`${good}{broken\n\n${good}`)).toHaveLength(2);
});

test("readJournal picks up new calls and puts the rotated file first", () => {
	const directory = mkdtempSync(join(tmpdir(), "earpiece-journal-"));
	const file = join(directory, "activity.jsonl");
	expect(readJournal(file)).toEqual([]);
	writeFileSync(join(directory, "activity.1.jsonl"), line("old", 10));
	writeFileSync(file, line("tasks", 11));
	expect(readJournal(file).map((entry) => entry.tool)).toEqual(["old", "tasks"]);
	appendFileSync(file, line("check_in", 12));
	expect(readJournal(file).map((entry) => entry.tool)).toEqual(["old", "tasks", "check_in"]);
});
