// Reads ~/.earpiece/activity.jsonl (and its one rotation) written by the server.
import { readFileSync } from "node:fs";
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
	const read = (path: string) => {
		try {
			return readFileSync(path, "utf8");
		} catch {
			return "";
		}
	};
	return parseJournal(read(rotatedPath(file)) + "\n" + read(file)).sort((a, b) => a.at.localeCompare(b.at));
}

export function between(entries: ActivityEntry[], start: string, end: string | null) {
	return entries.filter((entry) => entry.at >= start && (end === null || entry.at <= end));
}

export const SCREEN_TOOLS = new Set(["freefall_observe", "freefall_decide"]);
export const isScreen = (entry: ActivityEntry) => SCREEN_TOOLS.has(entry.tool) || (entry.tool === "freefall_start_task" && entry.outcome === "ok");
