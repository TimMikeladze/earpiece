// Voice command forms to config values. Shared so the settings window can show
// the YAML a save writes and flag placeholder mistakes before `earpiece check`.
import type { CommandForm } from "./types";

export type CommandValue = {
	description: string;
	triggers?: string[];
	projects?: string[];
	params?: Record<string, string | { description: string; optional?: boolean }>;
	prompt?: string;
	tool?: string;
	args?: Record<string, unknown>;
};

const NAME = /^[a-zA-Z0-9_-]{1,64}$/;
const PARAM = /^[A-Za-z_][\w-]*$/;

// "true", "false" and integers become typed values. Anything else stays a string.
export function argValue(text: string): unknown {
	if (text === "true") return true;
	if (text === "false") return false;
	if (/^-?\d+$/.test(text)) return Number(text);
	return text;
}

export function validateForm(form: CommandForm): string | null {
	if (!NAME.test(form.name)) return "Name can use letters, digits, _ and -, up to 64 characters.";
	if (!form.description.trim()) return "Add a description. The assistant reads it to decide when to call the command.";
	if (form.mode === "prompt" && !form.prompt.trim()) return "Add a prompt, or switch to Run a tool.";
	if (form.mode === "tool" && !form.tool.trim()) return "Pick a tool to run.";
	const bad = form.params.find((param) => !PARAM.test(param.name) || !param.description.trim());
	if (bad) return `Param "${bad.name || "(unnamed)"}" needs a name of letters, digits, _ or - and a description.`;
	if (cleanProjects(form).length && form.params.some((param) => param.name === "project")) return "Remove the project param. The command's projects fill {project}.";
	if (form.args.some((arg) => arg.key === "confirmed")) return "Approval can't be preset. The assistant still asks you.";
	return null;
}

export function cleanProjects(form: CommandForm) {
	return [...new Set(form.projects.map((project) => project.trim()).filter(Boolean))];
}

export function formToCommand(form: CommandForm): CommandValue {
	const triggers = form.triggers.map((trigger) => trigger.trim()).filter(Boolean);
	const params = Object.fromEntries(form.params.map((param) => [param.name, param.optional ? { description: param.description, optional: true } : param.description]));
	const args = Object.fromEntries(form.args.filter((arg) => arg.key.trim() && arg.value !== "").map((arg) => [arg.key.trim(), argValue(arg.value)]));
	return {
		description: form.description.trim(),
		...(triggers.length ? { triggers } : {}),
		...(cleanProjects(form).length ? { projects: cleanProjects(form) } : {}),
		...(form.params.length ? { params } : {}),
		...(form.mode === "tool" ? { tool: form.tool.trim(), ...(Object.keys(args).length ? { args } : {}) } : {}),
		...(form.prompt.trim() ? { prompt: form.prompt.trim() } : {}),
	};
}

// {name} in the prompt and args, and <name> in triggers, against declared params.
// An undeclared {name} fails `earpiece check`; an unused param only wastes a slot.
export function placeholderIssues(form: CommandForm) {
	const declared = new Set(form.params.map((param) => param.name).filter(Boolean));
	const used = new Set<string>();
	const texts = [form.prompt, ...(form.mode === "tool" ? form.args.map((arg) => arg.value) : [])];
	for (const text of texts) for (const match of text.matchAll(/\{([A-Za-z_][\w-]*)\}/g)) used.add(match[1]);
	const spoken = new Set<string>();
	for (const trigger of form.triggers) for (const match of trigger.matchAll(/<([A-Za-z_][\w-]*)>/g)) spoken.add(match[1]);
	return {
		undeclared: [...used].filter((name) => !declared.has(name) && !(name === "project" && cleanProjects(form).length)),
		unused: [...declared].filter((name) => !used.has(name) && !spoken.has(name)),
	};
}
