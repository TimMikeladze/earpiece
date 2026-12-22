// Turns probe results into the Status checklist. Pure, so it's tested directly.
import type { ActivityEntry, Check } from "../shared/types";
import { ago, clock, plural } from "../shared/format";
import type { ConfigCheck, RegistrationResult } from "./earpiece";
import { tilde, type Power, type SleepAssertion } from "./system";

export interface Probes {
	assertions: SleepAssertion[];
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
	const holders = awakeHolders(p.assertions);
	if (holders.length) {
		const named = holders.length > MAX_HOLDERS ? `${holders.slice(0, MAX_HOLDERS).join(", ")} and ${holders.length - MAX_HOLDERS} more` : holders.join(", ");
		return { ...base, state: "ok", detail: `Kept awake by ${named}.` };
	}
	return { ...base, state: "warn", detail: "Nothing is keeping this Mac awake. It can sleep while you're away, and calls won't get through." };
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
		: { id: "online", label: "Online", state: "fail", problem: "This Mac is offline", detail: "No network route. Your phone can't reach this Mac." };
}

function claude(p: Probes): Check {
	return p.claude
		? { id: "claude", label: "Claude Desktop", state: "ok", detail: `Running since ${clock(p.claude.startedAt)}.` }
		: { id: "claude", label: "Claude Desktop", state: "fail", problem: "Claude Desktop isn't running", detail: "Earpiece only answers while it's open.", action: { id: "open-claude", label: "Open Claude Desktop" } };
}

function registration(p: Probes): Check {
	const problem = p.registration.ok ? p.registration.registration.problem : p.registration.reason;
	if (!p.registration.ok || problem) {
		return { id: "registered", label: "Earpiece registered", state: "fail", problem: p.registration.ok ? "Earpiece can't start" : "Earpiece isn't set up", detail: `${problem} Run setup to register it${p.registration.ok ? " again" : ""}.`, action: { id: "run-setup", label: "Run setup in Terminal" } };
	}
	return { id: "registered", label: "Earpiece registered", state: "ok", detail: tilde(p.registration.registration.serverPath) };
}

// The first line, without the long path and the colon that leads into a code frame.
export function configError(error: string, path: string) {
	return error.split("\n")[0].replaceAll(path, "config.yaml").replace(/:\s*$/, ".");
}

function configValid(p: Probes): Check {
	const base = { id: "config", label: "Config valid" };
	if (!p.registration.ok || p.registration.registration.problem) return { ...base, state: "warn", detail: "Waiting for a registration to check against." };
	if (!p.configCheck) return { ...base, state: "warn", detail: "Checking…" };
	if (!p.configCheck.ok) {
		return { ...base, state: "fail", problem: "config.yaml has an error", detail: configError(p.configCheck.error, p.registration.registration.configPath) || "earpiece check failed.", action: { id: "open-config", label: "Open config.yaml" } };
	}
	const tools = p.configCheck.tools === null ? "" : `${plural(p.configCheck.tools, "tool")}, `;
	return { ...base, state: "ok", detail: `${tools}${plural(p.configCheck.commands.length, "voice command")}.` };
}

// Not while the config has an error: Claude Desktop would restart into an Earpiece that can't start.
export function needsRestart({ claude, configModified, configCheck }: Pick<Probes, "claude" | "configModified" | "configCheck">) {
	return Boolean(claude && configModified && configModified > claude.startedAt && configCheck?.ok);
}

function configApplied(p: Probes): Check {
	const base = { id: "applied", label: "Config applied" };
	if (!p.claude || !p.configModified) return { ...base, state: "ok", detail: "Claude Desktop loads the config when it starts." };
	const changed = p.configModified > p.claude.startedAt;
	if (changed && !p.configCheck) return { ...base, state: "warn", detail: "config.yaml changed. Checking it…" };
	if (changed && !p.configCheck?.ok) {
		return { ...base, state: "warn", detail: "Claude Desktop still runs with the earlier config. Fix config.yaml before you restart it." };
	}
	if (needsRestart(p)) {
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
	const base = { id: "last-call", label: "Phone reaches this Mac" };
	if (p.registration.ok && !p.journalSupported) {
		return { ...base, state: "warn", detail: "Can't check yet: your copy of Earpiece is out of date. Update it, then restart Claude Desktop.", action: { id: "run-setup", label: "Update Earpiece" } };
	}
	if (!p.journal) return { ...base, state: "warn", detail: "Can't check: activity logging is turned off in config.yaml (activityFile: false)." };
	if (!p.lastCall) return { ...base, state: "warn", detail: "Not checked yet. Run the phone test below once." };
	return { ...base, state: "ok", detail: `Yes. Your phone last used Earpiece ${ago(p.lastCall.at, p.now)} (${p.lastCall.tool}).` };
}

export function buildChecks(p: Probes): Check[] {
	return [awake(p), lidAndPower(p), network(p), claude(p), registration(p), configValid(p), configApplied(p), lastCall(p)];
}

export function summarize(checks: Check[]): { ready: boolean; summary: string } {
	const failed = checks.filter((check) => check.state === "fail");
	if (failed.length) return { ready: false, summary: `${failed[0].problem ?? failed[0].label}${failed.length > 1 ? `, and ${plural(failed.length - 1, "more problem")}` : ""}` };
	const warned = checks.filter((check) => check.state === "warn").length;
	return { ready: true, summary: warned ? `Calls get through, ${plural(warned, "thing")} to check` : "Calls get through" };
}
