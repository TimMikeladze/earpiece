// Builds the away report for one on-call session. Pure.
import type { ActivityEntry, LiveTask, OnCallSession, Report, ReportItem } from "../shared/types";
import { between, isScreen } from "./activity";
import { isWaiting } from "./server-client";

const TARGET_KEYS = ["task", "target", "name", "project", "worktree", "terminal", "id", "query", "repo"];

export function target(entry: ActivityEntry): string {
	return TARGET_KEYS.flatMap((key) => (typeof entry.args[key] === "string" && entry.args[key] ? [String(entry.args[key])] : [])).join(" / ");
}

// orca_stop_agent → "Stop agent". Commands keep their own name.
export function action(entry: ActivityEntry): string {
	const name = entry.adapter && entry.adapter !== "command" && entry.tool.startsWith(`${entry.adapter}_`)
		? entry.tool.slice(entry.adapter.length + 1)
		: entry.tool;
	const words = name.replace(/[_-]+/g, " ");
	return words.charAt(0).toUpperCase() + words.slice(1);
}

function item(entry: ActivityEntry, title: string, detail: string): ReportItem {
	return { at: entry.at, title, detail };
}

function screenItem(entry: ActivityEntry): ReportItem {
	if (entry.tool === "freefall_decide") {
		const question = typeof entry.args.question === "string" ? `"${entry.args.question}" ` : "";
		return item(entry, `${question}${entry.result}`.trim(), "freefall_decide");
	}
	if (entry.tool === "freefall_start_task") {
		return item(entry, `Started a desktop task: ${String(entry.args.prompt ?? "")}`, `freefall_start_task · ${String(entry.args.mode ?? "dry-run")}`);
	}
	return item(entry, "Read the screen", entry.tool);
}

function notRunItem(entry: ActivityEntry): ReportItem {
	const what = `${action(entry)}${target(entry) ? ` ${target(entry)}` : ""}`;
	const title = entry.outcome === "refused" ? `${what} waited for approval` : entry.outcome === "invalid" ? `${what} refused` : `${what} failed`;
	const detail = entry.outcome === "refused" ? `${entry.tool} · no confirmed: true, nothing ran` : `${entry.tool} · ${entry.result}`;
	return item(entry, title, detail);
}

export function buildReport(session: OnCallSession, journal: ActivityEntry[], tasks: LiveTask[]): Report {
	const entries = between(journal, session.start, session.end);
	const inSession = (at: string) => at >= session.start && (session.end === null || at <= session.end);
	return {
		session,
		calls: entries.length,
		waiting: tasks.filter(isWaiting),
		started: tasks.filter((task) => inSession(task.startedAt)).sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
		approved: entries
			.filter((entry) => entry.confirmed === true && entry.outcome === "ok")
			.map((entry) => item(entry, `${action(entry)}${target(entry) ? ` ${target(entry)}` : ""}`, `${entry.tool} · confirmed: true`)),
		screen: entries.filter(isScreen).map(screenItem),
		notRun: entries.filter((entry) => entry.outcome !== "ok").map(notRunItem),
		all: [...entries].reverse(),
	};
}
