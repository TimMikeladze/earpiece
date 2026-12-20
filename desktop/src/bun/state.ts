// The app's own state: on-call sessions and preferences, in ~/.earpiece/desktop.json.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { OnCallSession, ShowIn } from "../shared/types";
import { earpieceHome } from "./earpiece";

export interface DesktopState {
	sessions: OnCallSession[];
	awayMinutes: number;
	launchAtLogin: boolean;
	showIn: ShowIn;
	testLineSince: string | null;
	// The newest version a notification was shown for, so each release notifies once.
	notifiedVersion: string | null;
}

const MAX_SESSIONS = 50;

export const defaultState = (): DesktopState => ({ sessions: [], awayMinutes: 5, launchAtLogin: false, showIn: "menu-bar", testLineSince: null, notifiedVersion: null });

const SHOW_IN: ShowIn[] = ["menu-bar", "dock", "both"];

export function statePath() {
	return join(earpieceHome(), "desktop.json");
}

export function loadState(path = statePath()): DesktopState {
	try {
		const state = { ...defaultState(), ...(JSON.parse(readFileSync(path, "utf8")) as Partial<DesktopState>) };
		// A hand-edited or future value would otherwise hide both the tray and the Dock icon.
		return SHOW_IN.includes(state.showIn) ? state : { ...state, showIn: "menu-bar" };
	} catch {
		return defaultState();
	}
}

export function saveState(state: DesktopState, path = statePath()) {
	mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
	const temp = `${path}.${process.pid}.tmp`;
	writeFileSync(temp, JSON.stringify({ ...state, sessions: state.sessions.slice(-MAX_SESSIONS) }, null, 2), { mode: 0o600 });
	renameSync(temp, path);
}

export function openSession(state: DesktopState): OnCallSession | null {
	const last = state.sessions.at(-1);
	return last && last.end === null ? last : null;
}

export function startSession(state: DesktopState, now = new Date()): DesktopState {
	if (openSession(state)) return state;
	const session = { id: now.toISOString(), start: now.toISOString(), end: null };
	return { ...state, sessions: [...state.sessions, session] };
}

export function endSession(state: DesktopState, now = new Date()): DesktopState {
	const open = openSession(state);
	if (!open) return state;
	return { ...state, sessions: state.sessions.map((session) => (session === open ? { ...session, end: now.toISOString() } : session)) };
}

// Away ends when input comes back after at least awayMinutes of idle time.
export class AwayTracker {
	private peakIdle = 0;

	constructor(private awaySeconds: number) {}

	// Returns true once, when the person is back.
	observe(idleSeconds: number): boolean {
		if (idleSeconds >= this.peakIdle) {
			this.peakIdle = idleSeconds;
			return false;
		}
		const back = this.peakIdle >= this.awaySeconds && idleSeconds < 30;
		if (back || idleSeconds < 30) this.peakIdle = idleSeconds;
		return back;
	}
}
