import { describe, expect, test } from "bun:test";
import { formToCommand, placeholderIssues, validateForm } from "../src/shared/command";
import type { CommandForm } from "../src/shared/types";

const form = (patch: Partial<CommandForm>): CommandForm => ({ name: "x", description: "X.", triggers: [], projects: [], params: [], mode: "prompt", prompt: "", tool: "", args: [], ...patch });

describe("command forms", () => {
	test("blank args are left out so the assistant fills them", () => {
		const value = formToCommand(form({ mode: "tool", tool: "orca_start_task", args: [{ key: "project", value: "{project}" }, { key: "name", value: "" }] }));
		expect(value.args).toEqual({ project: "{project}" });
	});

	test("undeclared placeholders are flagged, spoken-only params count as used", () => {
		const issues = placeholderIssues(form({
			triggers: ["look into <problem> in <project>"],
			params: [{ name: "problem", description: "p", optional: false }, { name: "project", description: "p", optional: false }, { name: "agent", description: "a", optional: true }],
			prompt: "Look into {problem} with {owner}.",
		}));
		expect(issues).toEqual({ undeclared: ["owner"], unused: ["agent"] });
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
});
