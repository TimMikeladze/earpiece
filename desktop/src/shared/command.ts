// Voice command forms to config values. Shared so the settings window can show
// the YAML a save writes and flag placeholder mistakes before `earpiece check`.
import type { CommandForm, ToolInfo } from "./types";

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

const PLACEHOLDER = /\{([A-Za-z_][\w-]*)\}/g;

function parseCollection(text: string): unknown {
	try {
		const value: unknown = JSON.parse(text);
		return typeof value === "object" && value !== null ? value : text;
	} catch {
		return text;
	}
}

// The typed value for a form field. Without a known type, "true", "false", integers
// and JSON lists or objects become typed values. Text that doesn't fit the type is
// passed on as written, and `earpiece check` names the field.
export function argValue(text: string, type?: string): unknown {
	if (type === "string") return text;
	if ((!type || type === "boolean") && (text === "true" || text === "false")) return text === "true";
	if ((!type || type === "integer" || type === "number") && /^-?\d+$/.test(text)) return Number(text);
	if (type === "number" && /^-?\d*\.\d+$/.test(text)) return Number(text);
	if (!type || type === "array" || type === "object") return parseCollection(text);
	return text;
}

function valueType(value: unknown) {
	return Array.isArray(value) ? "array" : typeof value;
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : typeof value === "string" ? [value] : []);
const text = (value: unknown) => (value === undefined || value === null ? "" : String(value));
const entries = (value: unknown): [string, unknown][] => (value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : []);

// Reads whatever a hand-written file holds. A wrong shape becomes an empty field
// here and an error in `earpiece check`.
export function commandToForm(name: string, raw: unknown): CommandForm {
	const value = Object.fromEntries(entries(raw)) as Partial<Record<keyof CommandValue, unknown>>;
	return {
		name,
		description: text(value.description),
		triggers: strings(value.triggers),
		projects: strings(value.projects),
		params: entries(value.params).map(([key, param]) => {
			const { description, optional } = (param && typeof param === "object" ? param : { description: param }) as { description?: unknown; optional?: unknown };
			return { name: key, description: text(description), optional: Boolean(optional) };
		}),
		mode: value.tool ? "tool" : "prompt",
		prompt: text(value.prompt),
		tool: text(value.tool),
		args: entries(value.args).map(([key, arg]) => ({ key, value: typeof arg === "string" ? arg : JSON.stringify(arg), type: valueType(arg) })),
	};
}

// "Ship check" to "ship-check". A <param> in a phrase is left out.
export function commandName(phrase: string) {
	const words = phrase.replace(/<[^>]*>/g, " ").toLowerCase().replace(/['’]/g, "").split(/[^a-z0-9_]+/).filter(Boolean);
	// "Look into <problem> in <project>" is look-into, not look-into-in.
	while (words.length > 1 && /^(in|on|for|to|at|with|from|of|the|a|an|and)$/.test(words.at(-1)!)) words.pop();
	return words.join("-").slice(0, 64);
}

export const paramDescription = (name: string) => `The ${name.replace(/[-_]+/g, " ")}, in the user's words`;

export function validateForm(form: CommandForm): string | null {
	if (!NAME.test(form.name)) return "Name can use letters, digits, _ and -, up to 64 characters.";
	if (!form.description.trim()) return "Add a description. The assistant reads it to decide when to call the command.";
	if (form.mode === "prompt" && !form.prompt.trim()) return "Add a prompt, or switch to Run a tool.";
	if (form.mode === "tool" && !form.tool.trim()) return "Pick a tool to run.";
	const bad = form.params.find((param) => !PARAM.test(param.name) || !param.description.trim());
	if (bad) return `Param "${bad.name || "(unnamed)"}" needs a name of letters, digits, _ or - and a description.`;
	const twice = form.params.find((param, index) => form.params.findIndex((other) => other.name === param.name) !== index);
	if (twice) return `Param "${twice.name}" is listed twice.`;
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
	const args = Object.fromEntries(form.args.filter((arg) => arg.key.trim() && arg.value !== "").map((arg) => [arg.key.trim(), argValue(arg.value, arg.type)]));
	return {
		description: form.description.trim(),
		...(triggers.length ? { triggers } : {}),
		...(cleanProjects(form).length ? { projects: cleanProjects(form) } : {}),
		...(form.params.length ? { params } : {}),
		...(form.mode === "tool" ? { tool: form.tool.trim(), ...(Object.keys(args).length ? { args } : {}) } : {}),
		...(form.prompt.trim() ? { prompt: form.prompt.trim() } : {}),
	};
}

// Required arguments the tool needs that neither the form nor the command's projects fill.
export function missingArgs(form: CommandForm, tool: ToolInfo | undefined) {
	if (form.mode !== "tool" || !tool) return [];
	const filled = new Set(form.args.filter((arg) => arg.value !== "").map((arg) => arg.key));
	if (cleanProjects(form).length) filled.add("project");
	return tool.required.filter((key) => !filled.has(key));
}

// {name} in the prompt and args, and <name> in triggers, against declared params.
// An undeclared {name} fails `earpiece check`; an unused param only wastes a slot,
// and an undeclared <name> is only a word the assistant hears.
export function placeholderIssues(form: CommandForm) {
	const declared = new Set(form.params.map((param) => param.name).filter(Boolean));
	const used = new Set<string>();
	const texts = [form.prompt, ...(form.mode === "tool" ? form.args.map((arg) => arg.value) : [])];
	for (const text of texts) for (const match of text.matchAll(PLACEHOLDER)) used.add(match[1]);
	const spoken = new Set<string>();
	for (const trigger of form.triggers) for (const match of trigger.matchAll(/<([A-Za-z_][\w-]*)>/g)) spoken.add(match[1]);
	const known = (name: string) => declared.has(name) || (name === "project" && cleanProjects(form).length > 0);
	return {
		spoken: [...spoken].filter((name) => !known(name) && !used.has(name)),
		undeclared: [...used].filter((name) => !known(name)),
		unused: [...declared].filter((name) => !used.has(name) && !spoken.has(name)),
	};
}
