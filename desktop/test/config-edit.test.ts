import { describe, expect, test } from "bun:test";
import { inflateSync } from "node:zlib";
import { parseDocument } from "yaml";
import { readCommands, setCommand, setProjects, setScalar } from "../src/bun/config-edit";
import { ICONS, encodePng, rasterize } from "../src/bun/icons";

const source = `# my config
commands:
  # morning summary
  brief-me:
    description: Spoken briefing.
    triggers: [ "brief me", "where are we" ]
    prompt: >-
      Call tasks, then brief me in under six sentences, most urgent first: tasks
      waiting on me, red CI, PRs to review, what's still running.
  wrap-up:
    description: End of day.
    prompt: Call tasks.
instructions: |
  Keep replies short.
`;

describe("config edits", () => {
	test("changing one field leaves comments, folded prompts and inline lists alone", () => {
		const document = parseDocument(source);
		const [form] = readCommands(document);
		setCommand(document, "brief-me", { ...form, description: "Spoken briefing, most urgent first." });
		expect(document.toString()).toBe(source.replace("Spoken briefing.", "Spoken briefing, most urgent first."));
	});

	test("adding a trigger keeps the list inline", () => {
		const document = parseDocument(source);
		const [form] = readCommands(document);
		setCommand(document, "brief-me", { ...form, triggers: [...form.triggers, "status check"] });
		expect(document.toString()).toContain('triggers: [ "brief me", "where are we", "status check" ]');
		expect(document.toString()).toContain("    prompt: >-\n");
	});

	test("renaming keeps the command's position and refuses duplicates", () => {
		const document = parseDocument(source);
		const [form] = readCommands(document);
		setCommand(document, "brief-me", { ...form, name: "briefing" });
		expect(readCommands(document).map((c) => c.name)).toEqual(["briefing", "wrap-up"]);
		expect(() => setCommand(document, "briefing", { ...form, name: "wrap-up" })).toThrow("A command named wrap-up already exists.");
	});

	test("tool commands get typed args", () => {
		const document = parseDocument(source);
		setCommand(document, null, { name: "status", description: "Status.", triggers: [], projects: [], params: [], mode: "tool", prompt: "", tool: "orca_status", args: [{ key: "limit", value: "3" }, { key: "all", value: "true" }] });
		expect(document.toJS().commands.status).toEqual({ description: "Status.", tool: "orca_status", args: { limit: 3, all: true } });
	});

	test("a command's projects round-trip and clearing them removes the key", () => {
		const document = parseDocument(source);
		const [, wrapUp] = readCommands(document);
		setCommand(document, "wrap-up", { ...wrapUp, projects: ["monorepo", "site"] });
		expect(readCommands(document)[1].projects).toEqual(["monorepo", "site"]);
		expect(document.toJS().commands["wrap-up"].projects).toEqual(["monorepo", "site"]);
		setCommand(document, "wrap-up", { ...wrapUp, projects: [] });
		expect(document.toString()).toBe(source);
	});

	test("renaming a project renames it in voice commands and keeps inline lists", () => {
		const document = parseDocument(`commands:
  a:
    description: A.
    projects: [ "my-app", "site" ]
    prompt: Go.
  b:
    description: B.
    projects: [my-app, web]
    prompt: Go.
  c:
    description: C.
    prompt: Go.
projects:
  my-app:
    defaultAgent: codex
`);
		setProjects(document, [{ key: "web", original: "my-app", defaultAgent: "codex", launchCommand: "", worktreeRoot: "" }]);
		expect(document.toString()).toContain('projects: [ "web", "site" ]');
		expect(document.toJS().commands.b.projects).toEqual(["web"]);
		expect(document.toJS().projects).toEqual({ web: { defaultAgent: "codex" } });
	});

	test("projects and scalars", () => {
		const document = parseDocument(source);
		setProjects(document, [{ key: "my-app", defaultAgent: "codex", launchCommand: "", worktreeRoot: "" }]);
		setScalar(document, "instructions", "Keep replies to one sentence.\n");
		expect(document.toJS().projects).toEqual({ "my-app": { defaultAgent: "codex" } });
		expect(document.toString()).toContain("instructions: |\n  Keep replies to one sentence.\n");
	});
});

describe("tray icons", () => {
	test("every state encodes as a 36px PNG with visible pixels", () => {
		for (const { shapes } of Object.values(ICONS)) {
			const pixels = rasterize(shapes);
			const png = Buffer.from(encodePng(pixels));
			expect(png.subarray(1, 4).toString()).toBe("PNG");
			expect(png.readUInt32BE(16)).toBe(36);
			const idat = png.indexOf("IDAT");
			const raw = inflateSync(png.subarray(idat + 4, idat + 4 + png.readUInt32BE(idat - 4)));
			expect(raw.length).toBe(36 * (36 * 4 + 1));
			expect(pixels.some((value, index) => index % 4 === 3 && value > 0)).toBe(true);
		}
	});
});
