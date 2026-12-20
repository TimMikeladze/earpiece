import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadState, saveState } from "../src/bun/state";

function file(contents: unknown) {
	const path = join(mkdtempSync(join(tmpdir(), "earpiece-state-")), "desktop.json");
	writeFileSync(path, JSON.stringify(contents));
	return path;
}

describe("showIn", () => {
	test("desktop.json from before the setting shows the menu bar icon only", () => {
		expect(loadState(file({ awayMinutes: 10, launchAtLogin: true })).showIn).toBe("menu-bar");
	});

	test("an unknown value falls back to the menu bar, so the app never hides both icons", () => {
		expect(loadState(file({ showIn: "nowhere" })).showIn).toBe("menu-bar");
	});

	test("keys from older versions are dropped", () => {
		const state = loadState(file({ sessions: [{ id: "s", start: "x", end: null }], awayMinutes: 10, showIn: "both" }));
		expect(state).not.toHaveProperty("sessions");
		expect(state).not.toHaveProperty("awayMinutes");
		expect(state.showIn).toBe("both");
	});

	test("a saved choice survives a restart", () => {
		const path = file({});
		saveState({ ...loadState(path), showIn: "dock" }, path);
		expect(loadState(path).showIn).toBe("dock");
	});
});

describe("section", () => {
	test("opens on General until a section is picked, then on that one", () => {
		const path = file({});
		expect(loadState(path).section).toBe("general");
		saveState({ ...loadState(path), section: "adapters" }, path);
		expect(loadState(path).section).toBe("adapters");
	});

	test("a section that no longer exists falls back to General", () => {
		expect(loadState(file({ section: "report" })).section).toBe("general");
	});
});
