// Reads and writes ~/.earpiece/config.yaml with comments kept. Every save is
// checked with `earpiece check` on a temporary copy before it replaces the file.
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { Document, isCollection, isMap, isNode, isScalar, isSeq, parseDocument, type YAMLMap } from "yaml";
import type { CommandForm, ProjectForm, SaveResult } from "../shared/types";
import { checkConfig, type Registration } from "./earpiece";

type CommandValue = {
	description: string;
	triggers?: string[];
	params?: Record<string, string | { description: string; optional?: boolean }>;
	prompt?: string;
	tool?: string;
	args?: Record<string, unknown>;
};

const NAME = /^[a-zA-Z0-9_-]{1,64}$/;
const PARAM = /^[A-Za-z_][\w-]*$/;

export function readDocument(path: string): Document {
	if (!existsSync(path)) return new Document({});
	const document = parseDocument(readFileSync(path, "utf8"));
	if (document.errors.length) throw new Error(`Invalid YAML in ${path}: ${document.errors[0].message}`);
	return document;
}

export function commandToForm(name: string, value: CommandValue): CommandForm {
	return {
		name,
		description: value.description ?? "",
		triggers: value.triggers ?? [],
		params: Object.entries(value.params ?? {}).map(([key, param]) =>
			typeof param === "string" ? { name: key, description: param, optional: false } : { name: key, description: param.description, optional: Boolean(param.optional) }),
		mode: value.tool ? "tool" : "prompt",
		prompt: value.prompt ?? "",
		tool: value.tool ?? "",
		args: Object.entries(value.args ?? {}).map(([key, arg]) => ({ key, value: typeof arg === "string" ? arg : JSON.stringify(arg) })),
	};
}

export function readCommands(document: Document): CommandForm[] {
	const commands = (document.toJS() as { commands?: Record<string, CommandValue> } | null)?.commands ?? {};
	return Object.entries(commands).map(([name, value]) => commandToForm(name, value));
}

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
	if (form.args.some((arg) => arg.key === "confirmed")) return "Approval can't be preset. The assistant still asks you.";
	return null;
}

export function formToCommand(form: CommandForm): CommandValue {
	const triggers = form.triggers.map((trigger) => trigger.trim()).filter(Boolean);
	const params = Object.fromEntries(form.params.map((param) => [param.name, param.optional ? { description: param.description, optional: true } : param.description]));
	const args = Object.fromEntries(form.args.filter((arg) => arg.key.trim()).map((arg) => [arg.key.trim(), argValue(arg.value)]));
	return {
		description: form.description.trim(),
		...(triggers.length ? { triggers } : {}),
		...(form.params.length ? { params } : {}),
		...(form.mode === "tool" ? { tool: form.tool.trim(), ...(Object.keys(args).length ? { args } : {}) } : {}),
		...(form.prompt.trim() ? { prompt: form.prompt.trim() } : {}),
	};
}

function commandsMap(document: Document): YAMLMap {
	const existing = document.get("commands");
	if (isMap(existing)) return existing;
	document.set("commands", document.createNode({}));
	return document.get("commands") as YAMLMap;
}

// Writes only the fields that changed, so untouched fields keep their comments,
// folded prompts and inline lists.
function mergeInto(document: Document, target: YAMLMap, value: Record<string, unknown>) {
	for (const pair of [...target.items]) {
		const key = scalarKey(pair.key);
		if (!(key in value)) target.delete(pair.key);
	}
	for (const [key, next] of Object.entries(value)) {
		const current = target.get(key, true) as unknown;
		if (current !== undefined && isDeepStrictEqual(toJS(current), next)) continue;
		if (isScalar(current) && (typeof next === "string" || typeof next === "number" || typeof next === "boolean")) {
			current.value = next;
			continue;
		}
		if (isMap(current) && next && typeof next === "object" && !Array.isArray(next)) {
			mergeInto(document, current, next as Record<string, unknown>);
			continue;
		}
		const node = document.createNode(next);
		if (isCollection(current) && isCollection(node)) node.flow = current.flow;
		if (isSeq(current) && isSeq(node)) {
			// Keep the list's quoting: new items copy the style of the first old one.
			const style = isScalar(current.items[0]) ? current.items[0].type : undefined;
			node.items = node.items.map((item) => {
				const kept = current.items.find((old) => isScalar(old) && isScalar(item) && old.value === item.value);
				if (kept) return kept;
				if (style && isScalar(item)) item.type = style;
				return item;
			});
		}
		target.set(key, node);
	}
}

function scalarKey(key: unknown) {
	return String(isScalar(key) ? key.value : key);
}

function toJS(node: unknown) {
	return isNode(node) ? node.toJS(new Document()) : node;
}

export function setCommand(document: Document, original: string | null, form: CommandForm) {
	const commands = commandsMap(document);
	if (original !== form.name && commands.has(form.name)) throw new Error(`A command named ${form.name} already exists.`);
	const value = formToCommand(form) as unknown as Record<string, unknown>;
	const existing = original ? commands.items.find((item) => scalarKey(item.key) === original) : undefined;
	if (existing && isMap(existing.value)) {
		// Renaming keeps the command's position in the file.
		if (original !== form.name) existing.key = document.createNode(form.name);
		mergeInto(document, existing.value, value);
		return;
	}
	if (existing) {
		existing.key = document.createNode(form.name);
		existing.value = document.createNode(value);
		return;
	}
	commands.set(form.name, document.createNode(value));
}

export function deleteCommand(document: Document, name: string) {
	const commands = document.get("commands");
	if (isMap(commands)) commands.delete(name);
}

export function readProjects(document: Document): ProjectForm[] {
	const projects = (document.toJS() as { projects?: Record<string, Partial<ProjectForm>> } | null)?.projects ?? {};
	return Object.entries(projects).map(([key, value]) => ({
		key,
		defaultAgent: value.defaultAgent ?? "",
		launchCommand: value.launchCommand ?? "",
		worktreeRoot: value.worktreeRoot ?? "",
	}));
}

export function setProjects(document: Document, projects: ProjectForm[]) {
	const entries = projects.filter((project) => project.key.trim()).map((project) => [project.key.trim(), Object.fromEntries(
		(["defaultAgent", "launchCommand", "worktreeRoot"] as const).flatMap((key) => (project[key].trim() ? [[key, project[key].trim()]] : [])),
	)] as const);
	const existing = document.get("projects", true);
	if (!entries.length) document.delete("projects");
	else if (isMap(existing)) mergeInto(document, existing, Object.fromEntries(entries));
	else document.set("projects", document.createNode(Object.fromEntries(entries)));
}

export function setScalar(document: Document, key: string, value: unknown, empty: (v: unknown) => boolean = (v) => v === "" || v === undefined) {
	const existing = document.get(key, true);
	if (empty(value)) document.delete(key);
	else if (isScalar(existing) && typeof value !== "object") existing.value = value;
	else document.set(key, value);
}

// Writes next to the real file so relative paths in it resolve the same way.
export async function saveDocument(path: string, document: Document, registration: Registration): Promise<SaveResult> {
	const temp = join(dirname(path), `.config.desktop-${process.pid}-${Date.now()}.yaml`);
	writeFileSync(temp, document.toString(), { mode: 0o600 });
	try {
		const check = await checkConfig(registration, temp);
		if (!check.ok) return { ok: false, error: check.error.replaceAll(temp, "config.yaml") || "earpiece check failed." };
		renameSync(temp, path);
		const tools = check.tools === null ? "" : ` ${check.tools} tools.`;
		return { ok: true, message: `Saved to config.yaml. earpiece check passed.${tools}`, restartNeeded: true };
	} finally {
		rmSync(temp, { force: true });
	}
}
