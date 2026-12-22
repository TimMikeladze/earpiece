import { describe, expect, test } from "bun:test";
import { argValue, commandName, commandToForm, formToCommand, missingArgs, placeholderIssues, validateForm } from "../src/shared/command";
import type { CommandForm, ToolInfo } from "../src/shared/types";

const form = (patch: Partial<CommandForm>): CommandForm => ({ name: "x", description: "X.", triggers: [], projects: [], params: [], mode: "prompt", prompt: "", tool: "", args: [], ...patch });

describe("command forms", () => {
	test("blank args are left out", () => {
		const value = formToCommand(form({ mode: "tool", tool: "orca_start_task", args: [{ key: "project", value: "{project}" }, { key: "name", value: "" }] }));
		expect(value.args).toEqual({ project: "{project}" });
	});

	test("undeclared placeholders are flagged, spoken-only params count as used", () => {
		const issues = placeholderIssues(form({
			triggers: ["look into <problem> in <project>"],
			params: [{ name: "problem", description: "p", optional: false }, { name: "project", description: "p", optional: false }, { name: "agent", description: "a", optional: true }],
			prompt: "Look into {problem} with {owner}.",
		}));
		expect(issues).toEqual({ spoken: [], undeclared: ["owner"], unused: ["agent"] });
	});

	test("a command's projects count as {project} and are trimmed, deduplicated and written after triggers", () => {
		const tied = form({ triggers: ["ship it"], projects: [" monorepo ", "site", "monorepo", ""], prompt: "Check {project}." });
		expect(placeholderIssues(tied).undeclared).toEqual([]);
		expect(Object.keys(formToCommand(tied))).toEqual(["description", "triggers", "projects", "prompt"]);
		expect(formToCommand(tied).projects).toEqual(["monorepo", "site"]);
		expect(validateForm({ ...tied, params: [{ name: "project", description: "p", optional: false }] })).toContain("Remove the project param");
	});

	test("args only count in tool mode", () => {
		const issues = placeholderIssues(form({ prompt: "Go.", args: [{ key: "project", value: "{project}" }] }));
		expect(issues.undeclared).toEqual([]);
	});

	test("a spoken <name> with no param is reported apart from an undeclared {name}", () => {
		const issues = placeholderIssues(form({ triggers: ["look into <problem> in <project>"], projects: ["site"], prompt: "Go." }));
		expect(issues).toEqual({ spoken: ["problem"], undeclared: [], unused: [] });
	});

	test("arguments keep their type through the form", () => {
		const raw = { description: "X.", tool: "t", args: { list: ["a", "b"], map: { k: 1 }, count: 3, flag: false, code: "5", word: "true", project: "{project}" } };
		expect(formToCommand(commandToForm("x", raw)).args).toEqual(raw.args);
		expect(argValue("5", "string")).toBe("5");
		expect(argValue("5", "integer")).toBe(5);
		expect(argValue("1.5", "number")).toBe(1.5);
		expect(argValue('["a"]', "array")).toEqual(["a"]);
		expect(argValue("{problem}")).toBe("{problem}");
	});

	test("a hand-written command of the wrong shape still opens", () => {
		expect(commandToForm("x", null)).toMatchObject({ name: "x", description: "", triggers: [], params: [], args: [] });
		expect(commandToForm("x", { triggers: "standup", params: { a: null }, args: ["no"] })).toMatchObject({ triggers: ["standup"], params: [{ name: "a", description: "", optional: false }], args: [] });
	});

	test("two params with one name are refused", () => {
		const param = { name: "a", description: "A", optional: false };
		expect(validateForm(form({ prompt: "{a}", params: [param, { ...param, description: "B" }] }))).toBe('Param "a" is listed twice.');
	});

	test("required tool arguments are named, and the command's projects fill project", () => {
		const tool: ToolInfo = { name: "t", description: "", readOnly: false, needsApproval: false, params: ["project", "prompt", "agent"], required: ["project", "prompt"], info: {} };
		expect(missingArgs(form({ mode: "tool", tool: "t" }), tool)).toEqual(["project", "prompt"]);
		expect(missingArgs(form({ mode: "tool", tool: "t", projects: ["site"], args: [{ key: "prompt", value: "Go" }] }), tool)).toEqual([]);
	});

	test("a command is named after its first phrase", () => {
		expect(commandName("What's everyone doing?")).toBe("whats-everyone-doing");
		expect(commandName("Kick off <task> in <project>")).toBe("kick-off");
	});
});
