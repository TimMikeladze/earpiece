// Reads and writes ~/.earpiece/config.yaml with comments kept. Every save is
// checked with `earpiece check` on a temporary copy before it replaces the file.
import { existsSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { Document, isCollection, isMap, isNode, isScalar, isSeq, parseDocument, type YAMLMap } from "yaml";
import { commandToForm, formToCommand } from "../shared/command";
import type { CommandForm, DefaultsForm, ProjectForm, SaveResult } from "../shared/types";
import { checkConfig, type Registration } from "./earpiece";

export { argValue, commandToForm, formToCommand, validateForm } from "../shared/command";

export function readDocument(path: string): Document {
	if (!existsSync(path)) return new Document({});
	return parseConfig(path, readFileSync(path, "utf8"));
}

function parseConfig(path: string, text: string): Document {
	const document = parseDocument(text);
	if (document.errors.length) throw new Error(`Invalid YAML in ${path}: ${document.errors[0].message}`);
	return document;
}

const record = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : "");

export function readCommands(document: Document): CommandForm[] {
	return Object.entries(record(record(document.toJS()).commands)).map(([name, value]) => commandToForm(name, value));
}

export function readDefaults(document: Document): DefaultsForm {
	const config = record(document.toJS());
	return { defaultAgent: text(config.defaultAgent), projectsRoot: text(config.projectsRoot) };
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
	// `my-app:` with nothing under it is valid YAML and reads as null.
	return Object.entries(record(record(document.toJS()).projects)).map(([key, raw]) => {
		const value = record(raw);
		return {
			key,
			original: key,
			defaultAgent: text(value.defaultAgent),
			launchCommand: text(value.launchCommand),
			worktreeRoot: text(value.worktreeRoot),
		};
	});
}

// `known` is the keys the form was loaded with. A project in the file that isn't
// among them was added by someone else since, and stays.
export function setProjects(document: Document, projects: ProjectForm[], known?: string[]) {
	const named = projects.filter((project) => project.key.trim());
	const next: Record<string, unknown> = Object.fromEntries(named.map((project) => [project.key.trim(), Object.fromEntries(
		(["defaultAgent", "launchCommand", "worktreeRoot"] as const).flatMap((key) => (project[key].trim() ? [[key, project[key].trim()]] : [])),
	)]));
	const existing = document.get("projects", true);
	const map = isMap(existing) ? existing : undefined;
	if (map) {
		// Renamed in place first, so the project keeps its position and comments.
		for (const project of named) {
			const key = project.key.trim();
			const pair = project.original && project.original !== key ? map.items.find((item) => scalarKey(item.key) === project.original) : undefined;
			if (pair && !map.has(key) && !named.some((other) => other.key.trim() === project.original)) {
				if (isScalar(pair.key)) pair.key.value = key;
				else pair.key = document.createNode(key);
			}
		}
		const listed = new Set([...(known ?? []), ...projects.flatMap((project) => project.original ?? [])]);
		if (known) for (const pair of map.items) {
			const key = scalarKey(pair.key);
			if (!(key in next) && !listed.has(key)) next[key] = toJS(pair.value);
		}
	}
	if (!Object.keys(next).length) document.delete("projects");
	else if (map) mergeInto(document, map, next);
	else document.set("projects", document.createNode(next));
	for (const project of projects) {
		const key = project.key.trim();
		if (project.original && key && project.original !== key) renameProjectInCommands(document, project.original, key);
	}
}

// Replaces one entry in every command's projects list, keeping the list's style.
export function renameProjectInCommands(document: Document, from: string, to: string) {
	const commands = document.get("commands");
	if (!isMap(commands)) return 0;
	let renamed = 0;
	// The server matches project names without case, and so does the Projects pane.
	const is = (item: unknown, name: string) => isScalar(item) && String(item.value).trim().toLowerCase() === name.toLowerCase();
	for (const pair of commands.items) {
		const list = isMap(pair.value) ? pair.value.get("projects", true) : undefined;
		if (!isSeq(list)) continue;
		const index = list.items.findIndex((item) => is(item, from));
		if (index === -1) continue;
		const taken = list.items.some((item, i) => i !== index && is(item, to));
		if (taken) list.items.splice(index, 1);
		else (list.items[index] as { value: unknown }).value = to;
		renamed++;
	}
	return renamed;
}

export function setScalar(document: Document, key: string, value: unknown, empty: (v: unknown) => boolean = (v) => v === "" || v === undefined) {
	const existing = document.get(key, true);
	if (empty(value)) document.delete(key);
	else if (isScalar(existing) && typeof value !== "object") existing.value = value;
	else document.set(key, value);
}

const CHANGED = "config.yaml changed while it was being saved. Save again.";

// Reads the file, applies the edit and saves it. When someone else writes the file
// during the check, the edit is applied again to what they wrote.
export async function editConfig(path: string, registration: Registration, mutate: (document: Document) => void): Promise<SaveResult> {
	for (let attempt = 0; attempt < 3; attempt++) {
		const before = existsSync(path) ? readFileSync(path, "utf8") : null;
		const document = before === null ? new Document({}) : parseConfig(path, before);
		mutate(document);
		const result = await saveDocument(path, document, registration, before);
		if (result !== "changed") return result;
	}
	return { ok: false, error: CHANGED };
}

// The copy that gets checked sits next to config.yaml, so relative paths in it resolve
// the same way. A symlinked config.yaml keeps its link: the file behind it is replaced.
async function saveDocument(path: string, document: Document, registration: Registration, before: string | null): Promise<SaveResult | "changed"> {
	const stamp = `${process.pid}-${Date.now()}`;
	const temp = join(dirname(path), `.config.desktop-${stamp}.yaml`);
	const target = before === null ? path : realpathSync(path);
	const staged = join(dirname(target), `.config.desktop-${stamp}.new`);
	const contents = document.toString();
	try {
		writeFileSync(temp, contents, { mode: 0o600 });
		const check = await checkConfig(registration, temp);
		if (!check.ok) return { ok: false, error: check.error.replaceAll(temp, "config.yaml") || "earpiece check failed." };
		if ((existsSync(path) ? readFileSync(path, "utf8") : null) !== before) return "changed";
		writeFileSync(staged, contents, { mode: before === null ? 0o600 : statSync(target).mode & 0o777 });
		renameSync(staged, target);
		return { ok: true, message: "Saved. earpiece check passed.", restartNeeded: true };
	} finally {
		rmSync(temp, { force: true });
		rmSync(staged, { force: true });
	}
}
