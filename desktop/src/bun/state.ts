// The app's own preferences, in ~/.earpiece/desktop.json.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { SECTION_IDS, type SectionId, type ShowIn } from "../shared/types";
import { earpieceHome } from "./earpiece";

export interface DesktopState {
	launchAtLogin: boolean;
	showIn: ShowIn;
	// The section the app window opens on: the one picked last.
	section: SectionId;
	testLineSince: string | null;
	// The newest version a notification was shown for, so each release notifies once.
	notifiedVersion: string | null;
}

export const defaultState = (): DesktopState => ({ launchAtLogin: false, showIn: "menu-bar", section: "general", testLineSince: null, notifiedVersion: null });

const SHOW_IN: ShowIn[] = ["menu-bar", "dock", "both"];

export function statePath() {
	return join(earpieceHome(), "desktop.json");
}

export function loadState(path = statePath()): DesktopState {
	try {
		const saved = JSON.parse(readFileSync(path, "utf8")) as Partial<DesktopState>;
		// Keys from older versions (sessions, awayMinutes) are dropped on the next save.
		const state = Object.fromEntries(Object.entries(defaultState()).map(([key, value]) => [key, saved[key as keyof DesktopState] ?? value])) as unknown as DesktopState;
		// A hand-edited or future value would otherwise hide both the tray and the Dock icon.
		return {
			...state,
			showIn: SHOW_IN.includes(state.showIn) ? state.showIn : "menu-bar",
			section: SECTION_IDS.includes(state.section) ? state.section : "general",
		};
	} catch {
		return defaultState();
	}
}

export function saveState(state: DesktopState, path = statePath()) {
	mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
	const temp = `${path}.${process.pid}.tmp`;
	writeFileSync(temp, JSON.stringify(state, null, 2), { mode: 0o600 });
	renameSync(temp, path);
}
