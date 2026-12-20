// Turns probe results into the popover checklist. Pure, so it's tested directly.
import type { ActivityEntry, Check } from "../shared/types";
import { ago, clock, plural } from "../shared/format";
import type { ConfigCheck, RegistrationResult } from "./earpiece";
import type { Power, SleepAssertion } from "./system";

export interface Probes {
	assertions: SleepAssertion[];
	holdingAwake: boolean;
	power: Power;
	clamshell: { closed: boolean; causesSleep: boolean } | null;
	network: { online: boolean; interface: string | null };
	claude: { pid: number; startedAt: Date } | null;
	registration: RegistrationResult;
	configCheck: ConfigCheck | null;
	configModified: Date | null;
	lastCall: ActivityEntry | null;
	journal: string | null;
	journalSupported: boolean;
	now: Date;
}

const LOW_BATTERY = 30;
const MAX_HOLDERS = 3;

// System daemons hold short assertions all the time. Only apps are worth naming.
export function awakeHolders(assertions: SleepAssertion[]): string[] {
	const apps = assertions.filter((a) => !/^[a-z0-9_.-]+d$/.test(a.process) && a.process !== "kernel_task");
	return [...new Set(apps.map((a) => (a.process === "Claude" ? "Claude Desktop" : a.process)))];
}

function awake(p: Probes): Check {
	const base = { id: "awake", label: "Mac stays awake" };
	if (p.holdingAwake) return { ...base, state: "ok", detail: "Earpiece is holding an idle-sleep assertion while you're on call." };
	const holders = awakeHolders(p.assertions);
	if (holders.length) {
		const named = holders.length > MAX_HOLDERS ? `${holders.slice(0, MAX_HOLDERS).join(", ")} and ${holders.length - MAX_HOLDERS} more` : holders.join(", ");
		return { ...base, state: "ok", detail: `Kept awake by ${named}. Go out adds Earpiece's own.` };
	}
	return { ...base, state: "warn", detail: "Nothing is keeping this Mac awake. Go out holds an idle-sleep assertion until you're back." };
}

function lidAndPower(p: Probes): Check {
	const base = { id: "power", label: p.clamshell ? "Lid and power" : "Power" };
	const battery = p.power.source === "battery" ? `On battery at ${p.power.percent ?? "?"}%.` : p.power.percent !== null ? `On power, ${p.power.percent}%.` : "On power.";
	if (p.power.source === "battery" && p.power.percent !== null && p.power.percent < LOW_BATTERY) {
		return { ...base, state: "warn", detail: `${battery} Plug in before you leave.` };
	}
	if (p.clamshell?.causesSleep) {
		return { ...base, state: "warn", detail: `${battery} Closing the lid will sleep this Mac. Leave it open, or connect power and an external display.` };
	}
	return { ...base, state: "ok", detail: p.clamshell ? `${battery} Closing the lid won't sleep this Mac.` : battery };
}

function network(p: Probes): Check {
	return p.network.online
		? { id: "online", label: "Online", state: "ok", detail: `Network through ${p.network.interface}.` }
		: { id: "online", label: "Online", state: "fail", detail: "No network route. Your phone can't reach this Mac." };
}

function claude(p: Probes): Check {
	return p.claude
		? { id: "claude", label: "Claude Desktop", state: "ok", detail: `Running since ${clock(p.claude.startedAt)}.` }
		: { id: "claude", label: "Claude Desktop", state: "fail", detail: "Not running. Earpiece only answers while it's open.", action: { id: "open-claude", label: "Open Claude Desktop" } };
}

function registration(p: Probes): Check {
	if (!p.registration.ok) {
		return { id: "registered", label: "Earpiece registered", state: "fail", detail: `${p.registration.reason} Run setup to register it.`, action: { id: "run-setup", label: "Run setup in Terminal" } };
	}
	return { id: "registered", label: "Earpiece registered", state: "ok", detail: p.registration.registration.serverPath };
}

function configValid(p: Probes): Check {
	const base = { id: "config", label: "Config valid" };
	if (!p.registration.ok) return { ...base, state: "warn", detail: "Waiting for a registration to check against." };
	if (!p.configCheck) return { ...base, state: "warn", detail: "Checking…" };
	if (!p.configCheck.ok) {
		return { ...base, state: "fail", detail: p.configCheck.error.split("\n")[0] || "earpiece check failed.", action: { id: "open-config", label: "Open config.yaml" } };
	}
	const tools = p.configCheck.tools === null ? "" : `${plural(p.configCheck.tools, "tool")}, `;
	return { ...base, state: "ok", detail: `${tools}${plural(p.configCheck.commands.length, "voice command")}.` };
}

function configApplied(p: Probes): Check {
	const base = { id: "applied", label: "Config applied" };
	if (!p.claude || !p.configModified) return { ...base, state: "ok", detail: "Claude Desktop loads the config when it starts." };
	if (p.configModified > p.claude.startedAt) {
		return {
			...base,
			state: "warn",
			detail: `config.yaml changed at ${clock(p.configModified)}, after Claude Desktop started. Restart it to load the change.`,
			action: { id: "restart-claude", label: "Restart Claude Desktop…", confirm: "Restart now? Open conversations reload." },
		};
	}
	return { ...base, state: "ok", detail: "Claude Desktop has the current config." };
}

function lastCall(p: Probes): Check {
	const base = { id: "last-call", label: "Last call from your phone" };
	if (p.registration.ok && !p.journalSupported) {
		return { ...base, state: "warn", detail: "The installed Earpiece is too old to log what voice asks it to do. Run setup to update it, then restart Claude Desktop.", action: { id: "run-setup", label: "Run setup in Terminal" } };
	}
	if (!p.journal) return { ...base, state: "warn", detail: "The activity log is off (activityFile: false), so the app can't see calls from your phone." };
	if (!p.lastCall) return { ...base, state: "warn", detail: "Earpiece hasn't been called from your phone yet. Test the line to check the whole path.", action: { id: "test-line", label: "Test the line" } };
	return { ...base, state: "ok", detail: `${ago(p.lastCall.at, p.now)[0].toUpperCase()}${ago(p.lastCall.at, p.now).slice(1)}: ${p.lastCall.tool}.` };
}

export function buildChecks(p: Probes): Check[] {
	return [awake(p), lidAndPower(p), network(p), claude(p), registration(p), configValid(p), configApplied(p), lastCall(p)];
}

export function summarize(checks: Check[]): { ready: boolean; summary: string } {
	const failed = checks.filter((check) => check.state === "fail");
	if (failed.length) return { ready: false, summary: `Calls won't get through: ${failed[0].label}` };
	const warned = checks.filter((check) => check.state === "warn").length;
	return { ready: true, summary: warned ? `Calls get through, ${plural(warned, "thing")} to check` : "Calls get through" };
}
