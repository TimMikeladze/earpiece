// Reads ~/.earpiece/activity.jsonl (and its one rotation) written by the server.
import { readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import type { ActivityEntry } from "../shared/types";

export function rotatedPath(file: string) {
	const extension = extname(file);
	return join(dirname(file), `${basename(file, extension)}.1${extension}`);
}

export function parseJournal(text: string): ActivityEntry[] {
	return text.split("\n").flatMap((line) => {
		if (!line.trim()) return [];
		try {
			const entry = JSON.parse(line) as ActivityEntry;
			return typeof entry.tool === "string" && typeof entry.at === "string" ? [entry] : [];
		} catch {
			// A line cut off mid-write is skipped.
			return [];
		}
	});
}

export function readJournal(file: string | null): ActivityEntry[] {
	if (!file) return [];
	return [...readPart(rotatedPath(file)), ...readPart(file)].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

// The snapshot reads the journal every few seconds and the two files can hold 10 MB,
// so a file is parsed again only after it changed.
const parsed = new Map<string, { key: string; entries: ActivityEntry[] }>();
function readPart(path: string): ActivityEntry[] {
	try {
		const { mtimeMs, size, ino } = statSync(path);
		const key = `${ino}:${mtimeMs}:${size}`;
		const cached = parsed.get(path);
		if (cached?.key === key) return cached.entries;
		const entries = parseJournal(readFileSync(path, "utf8"));
		parsed.set(path, { key, entries });
		return entries;
	} catch {
		parsed.delete(path);
		return [];
	}
}

export const SCREEN_TOOLS = new Set(["freefall_observe", "freefall_decide"]);
export const isScreen = (entry: ActivityEntry) => SCREEN_TOOLS.has(entry.tool) || (entry.tool === "freefall_start_task" && entry.outcome === "ok");
