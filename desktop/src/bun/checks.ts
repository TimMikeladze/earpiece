// Turns probe results into the Status checklist. Pure, so it's tested directly.
import type { ActivityEntry, Check } from "../shared/types";
import { ago, clock, plural } from "../shared/format";
import { launchLine, type ConfigCheck } from "./earpiece";
import { isRegistered, pickHost, type HostState } from "./hosts";
import { compareVersions } from "./updates";
import { tilde, type Power, type SleepAssertion } from "./system";

export interface Probes {
	assertions: SleepAssertion[];
	power: Power;
	clamshell: { closed: boolean; causesSleep: boolean } | null;
	network: { online: boolean; interface: string | null };
	hosts: HostState[];
	configCheck: ConfigCheck | null;
	// What a launcher entry such as npx runs, and the newest on npm. null when unknown.
	launcherVersion: string | null;
	latestVersion: string | null;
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

// One running host is enough, whichever it is.
function hostRunning(p: Probes): Check {
	const able = p.hosts.filter((host) => host.registration.ok && !host.registration.registration.problem);
	const candidates = able.length ? able : [pickHost(p.hosts)];
	const label = candidates.length === 1 ? candidates[0].name : "Desktop app";
	const running = candidates.filter((host) => host.process);
	if (running.length) {
		const since = running.map((host) => (candidates.length === 1 ? "R" : `${host.name} r`) + `unning since ${clock(host.process!.startedAt)}.`);
		return { id: "host", label, state: "ok", detail: since.join(" ") };
	}
	const [first] = candidates;
	const problem = candidates.length === 1 ? `${first.name} isn't running` : `Neither ${candidates.map((host) => host.name).join(" nor ")} is running`;
	return { id: "host", label, state: "fail", problem, detail: "Earpiece only answers while it's open.", action: { id: first.open, label: `Open ${first.name}` } };
}

function registration(p: Probes): Check {
	const base = { id: "registered", label: "Earpiece registered" };
	const host = pickHost(p.hosts);
	const setup = { id: "run-setup", label: "Run setup in Terminal" } as const;
	if (!host.registration.ok) {
		// Codex only counts as a choice when its config exists but has no working entry.
		const others = p.hosts.filter((other) => other !== host && !other.registration.ok && !/no config file/.test(other.registration.reason));
		const reasons = [host, ...others].map((other) => (other.registration.ok ? "" : other.registration.reason)).join(" ");
		return { ...base, state: "fail", problem: "Earpiece isn't set up", detail: `${reasons} Run setup for Claude Desktop${others.length ? ", or add the server in Codex's settings" : ""}.`, action: setup };
	}
	const { problem } = host.registration.registration;
	if (problem) {
		// Setup only writes Claude Desktop's entry.
		const fix = host.id === "claude" ? "Run setup to register it again." : "Update the earpiece server in Codex's settings.";
		return { ...base, state: "fail", problem: "Earpiece can't start", detail: `${problem} ${fix}`, action: host.id === "claude" ? setup : { id: host.open, label: `Open ${host.name}` } };
	}
	const names = p.hosts.filter(isRegistered).map((other) => other.name).join(" and ");
	const line = tilde(launchLine(host.registration.registration));
	if (p.launcherVersion && p.latestVersion && compareVersions(p.launcherVersion, p.latestVersion) < 0) {
		const { args } = host.registration.registration;
		const fix = args.includes("earpiece") ? `npx keeps the version it downloaded first. In ${host.name}'s settings, change the argument earpiece to earpiece@latest.` : `Restart ${host.name} to update it.`;
		return { ...base, state: "warn", detail: `${host.name} runs Earpiece ${p.launcherVersion}, and ${p.latestVersion} is out. ${fix}`, ...(args.includes("earpiece") ? { action: { id: host.open, label: `Open ${host.name}` } } : {}) };
	}
	return { ...base, state: "ok", detail: names === "Claude Desktop" ? line : `In ${names}: ${line}` };
}

// The first line, without the long path and the colon that leads into a code frame.
export function configError(error: string, path: string) {
	return error.split("\n")[0].replaceAll(path, "config.yaml").replace(/:\s*$/, ".");
}

function configValid(p: Probes): Check {
	const base = { id: "config", label: "Config valid" };
	const { registration } = pickHost(p.hosts);
	if (!registration.ok || registration.registration.problem) return { ...base, state: "warn", detail: "Waiting for a registration to check against." };
	if (!p.configCheck) return { ...base, state: "warn", detail: "Checking…" };
	if (!p.configCheck.ok) {
		return { ...base, state: "fail", problem: "config.yaml has an error", detail: configError(p.configCheck.error, registration.registration.configPath) || "earpiece check failed.", action: { id: "open-config", label: "Open config.yaml" } };
	}
	const tools = p.configCheck.tools === null ? "" : `${plural(p.configCheck.tools, "tool")}, `;
	return { ...base, state: "ok", detail: `${tools}${plural(p.configCheck.commands.length, "voice command")}.` };
}

// Running hosts that read this config.yaml before it changed.
function outdated({ hosts, configModified }: Pick<Probes, "hosts" | "configModified">) {
	const { registration } = pickHost(hosts);
	const path = registration.ok ? registration.registration.configPath : null;
	return hosts.filter((host) => host.registration.ok && host.registration.registration.configPath === path && host.process && configModified && configModified > host.process.startedAt);
}

// Not while the config has an error: the host would restart into an Earpiece that can't start.
export function hostToRestart(p: Pick<Probes, "hosts" | "configModified" | "configCheck">): HostState | null {
	return p.configCheck?.ok ? outdated(p)[0] ?? null : null;
}

function configApplied(p: Probes): Check {
	const base = { id: "applied", label: "Config applied" };
	const host = pickHost(p.hosts);
	if (!host.process || !p.configModified) return { ...base, state: "ok", detail: `${host.name} loads the config when it starts.` };
	const old = outdated(p);
	if (!old.length) return { ...base, state: "ok", detail: `${host.name} has the current config.` };
	const names = old.map(({ name }) => name).join(" and ");
	if (!p.configCheck) return { ...base, state: "warn", detail: "config.yaml changed. Checking it…" };
	if (!p.configCheck.ok) {
		return { ...base, state: "warn", detail: `${names} still ${old.length === 1 ? "runs" : "run"} with the earlier config. Fix config.yaml before you restart ${old.length === 1 ? "it" : "them"}.` };
	}
	return {
		...base,
		state: "warn",
		detail: `config.yaml changed at ${clock(p.configModified)}, after ${names} started. Restart ${old.length === 1 ? "it" : "them"} to load the change.`,
		action: { id: old[0].restart, label: `Restart ${old[0].name}…`, confirm: `Restart now? ${old[0].restartNote}` },
	};
}

function lastCall(p: Probes): Check {
	const base = { id: "last-call", label: "Phone reaches this Mac" };
	if (pickHost(p.hosts).registration.ok && !p.journalSupported) {
		return { ...base, state: "warn", detail: `Can't check yet: your copy of Earpiece is out of date. Update it, then restart ${pickHost(p.hosts).name}.`, action: { id: "run-setup", label: "Update Earpiece" } };
	}
	if (!p.journal) return { ...base, state: "warn", detail: "Can't check: activity logging is turned off in config.yaml (activityFile: false)." };
	if (!p.lastCall) return { ...base, state: "warn", detail: "Not checked yet. Run the phone test below once." };
	return { ...base, state: "ok", detail: `Yes. Your phone last used Earpiece ${ago(p.lastCall.at, p.now)} (${p.lastCall.tool}).` };
}

export function buildChecks(p: Probes): Check[] {
	return [awake(p), lidAndPower(p), network(p), hostRunning(p), registration(p), configValid(p), configApplied(p), lastCall(p)];
}

export function summarize(checks: Check[]): { ready: boolean; summary: string } {
	const failed = checks.filter((check) => check.state === "fail");
	if (failed.length) return { ready: false, summary: `${failed[0].problem ?? failed[0].label}${failed.length > 1 ? `, and ${plural(failed.length - 1, "more problem")}` : ""}` };
	const warned = checks.filter((check) => check.state === "warn").length;
	return { ready: true, summary: warned ? `Calls get through, ${plural(warned, "thing")} to check` : "Calls get through" };
}
