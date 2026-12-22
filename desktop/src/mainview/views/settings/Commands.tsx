import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, MessageSquareText, Plus, Trash2, Wrench } from "lucide-react";
import { toast } from "sonner";
import { stringify } from "yaml";
import type { CommandForm, SaveResult, SettingsData, ToolInfo } from "../../../shared/types";
import { cleanProjects, commandName, formToCommand, missingArgs, paramDescription, placeholderIssues, validateForm } from "../../../shared/command";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { api } from "../../rpc";
import { Recipes } from "./recipes";
import { ToolArgs } from "./ToolArgs";
import { Callout, Chip, ChipInput, CommitInput, DeleteButton, Disclosure, Group, ListItem, PaneHeader, Row, same, SaveBar, SearchField, Segmented, useShortcut } from "./ui";
import { toolTag } from "./tags";

const NEW = "\u0000new";
const blankCommand = (projects: string[] = []): CommandForm => ({ name: "", description: "", triggers: [], projects, params: [], mode: "prompt", prompt: "", tool: "", args: [] });

// Sent by the Projects pane: open a command, or start one for a project.
export type CommandRequest = { name: string } | { project: string };

export function CommandsPane({ data, active, onSaved, onDirty, host, request }: {
	data: SettingsData;
	active: boolean;
	onSaved: (result: SaveResult) => boolean;
	onDirty: (dirty: boolean) => void;
	// Has to restart before a saved command works.
	host: string;
	request?: CommandRequest | null;
}) {
	// Drafts are kept per command, so switching commands never drops an edit.
	const [drafts, setDrafts] = useState<Record<string, CommandForm>>({});
	const [selected, setSelected] = useState<string | null>(data.commands[0]?.name ?? null);
	const [query, setQuery] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [deleting, setDeleting] = useState(false);
	// Text in the phrase or project field that hasn't become a chip yet.
	const [pending, setPending] = useState(false);
	// What the last save sent, until the reload brings it back.
	const sent = useRef<CommandForm | null>(null);

	const base = (key: string) => (key === NEW ? blankCommand() : data.commands.find((command) => command.name === key));
	const isDirty = (key: string) => key in drafts && !same(drafts[key], base(key));

	useEffect(() => {
		const names = new Set(data.commands.map((command) => command.name));
		setDrafts((current) => {
			const next: Record<string, CommandForm> = {};
			for (const [key, form] of Object.entries(current)) {
				// Anything typed while the save ran stays as a draft.
				if (sent.current && key === sent.current.name && same(form, sent.current)) continue;
				if (key !== NEW && !names.has(key)) continue;
				const original = key === NEW ? blankCommand() : data.commands.find((command) => command.name === key);
				if (!same(form, original)) next[key] = form;
			}
			return next;
		});
		sent.current = null;
		setSelected((current) => (current === NEW || (current && names.has(current)) ? current : data.commands[0]?.name ?? null));
	}, [data.commands]);

	const anyDirty = Object.keys(drafts).some(isDirty);
	useEffect(() => onDirty(anyDirty), [anyDirty]);

	const form = selected ? drafts[selected] ?? base(selected) ?? null : null;
	const setForm = (next: CommandForm) => {
		if (!selected) return;
		setDrafts((current) => ({ ...current, [selected]: next }));
		setError(null);
	};

	function select(key: string) {
		setSelected(key);
		setError(null);
	}

	function startNew(project = "") {
		setDrafts((current) => {
			if (!(NEW in current)) return { ...current, [NEW]: blankCommand(project ? [project] : []) };
			const draft = current[NEW];
			return project && !draft.projects.includes(project) ? { ...current, [NEW]: { ...draft, projects: [...draft.projects, project] } } : current;
		});
		select(NEW);
	}

	// A recipe or a copy of a command. An unsaved new command with edits isn't overwritten.
	function startFrom(form: CommandForm) {
		if (isDirty(NEW)) {
			select(NEW);
			return void toast.info("Save or discard this new command first.");
		}
		setDrafts((current) => ({ ...current, [NEW]: form }));
		select(NEW);
	}

	function duplicate(source: CommandForm) {
		const names = new Set(data.commands.map((command) => command.name));
		let name = `${source.name}-copy`;
		for (let n = 2; names.has(name); n++) name = `${source.name}-copy-${n}`;
		// Two commands with the same phrases would leave the assistant guessing.
		startFrom({ ...structuredClone(source), name, triggers: [] });
	}

	useEffect(() => {
		if (!request) return;
		if ("name" in request) select(request.name);
		else startNew(request.project);
	}, [request]);

	async function save() {
		if (!form || !selected || busy || !isDirty(selected)) return;
		const absent = missingArgs(form, data.tools.find((tool) => tool.name === form.tool));
		const invalid = validateForm(form) ?? (absent.length ? `${form.tool} needs ${absent.join(", ")}. Type a value or fill it from what you say.` : null);
		if (invalid) return setError(invalid);
		setBusy(true);
		setError(null);
		const result = await api.saveCommand({ original: selected === NEW ? null : selected, form });
		setBusy(false);
		if (!result.ok) return void setError(result.error);
		// Keep the draft visible under its new name until the reload brings it back.
		sent.current = form;
		setDrafts((current) => {
			const { [selected]: draft = form, ...rest } = current;
			return { ...rest, [form.name]: draft };
		});
		setSelected((current) => (current === selected ? form.name : current));
		const phrase = form.triggers[0];
		onSaved({ ...result, message: phrase ? `Saved ${form.name}. After ${host} restarts, say “${phrase}”.` : `Saved ${form.name}.` });
	}

	async function remove() {
		if (!selected) return;
		if (selected === NEW) {
			setDrafts(({ [NEW]: _, ...rest }) => rest);
			select(data.commands[0]?.name ?? "");
			return;
		}
		setDeleting(true);
		const result = await api.deleteCommand(selected);
		setDeleting(false);
		if (!result.ok) return void setError(result.error);
		setDrafts(({ [selected]: _, ...rest }) => rest);
		onSaved({ ...result, message: `Deleted ${selected}.` });
	}

	useShortcut(active, "s", () => void save());
	useShortcut(active, "n", () => startNew());

	const needle = query.trim().toLowerCase();
	const visible = data.commands.filter((command) =>
		!needle || [command.name, command.description, command.tool, ...command.projects, ...command.triggers].some((text) => text.toLowerCase().includes(needle)));
	const dirty = selected ? isDirty(selected) : false;

	return (
		<div className="flex h-full min-h-0 flex-col">
			<PaneHeader
				title="Voice commands"
				description="Say a phrase and the assistant runs a tool or follows a prompt you wrote."
				actions={
					<>
						{form && selected !== NEW && (
							<Button variant="ghost" size="sm" onClick={() => duplicate(form)}>
								<Copy /> Duplicate
							</Button>
						)}
						<Button variant="outline" size="sm" title="New command (⌘N)" onClick={() => startNew()}>
							<Plus /> New command
						</Button>
					</>
				}
			/>
			{/* Under 42rem the list sits above the editor. */}
			<div className="flex min-h-0 flex-1 flex-col border-t @2xl:flex-row">
				<nav aria-label="Voice commands" className="flex max-h-40 shrink-0 flex-col gap-2 border-b bg-muted/25 p-2.5 @2xl:max-h-none @2xl:w-56 @2xl:border-r @2xl:border-b-0 @4xl:w-64">
					{data.commands.length > 6 && <SearchField value={query} onChange={setQuery} placeholder="Filter commands" />}
					<div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
						{NEW in drafts && (
							<ListItem
								selected={selected === NEW}
								onClick={() => select(NEW)}
								icon={<Plus />}
								title={drafts[NEW].name || "New command"}
								subtitle={drafts[NEW].projects.length ? `${drafts[NEW].projects.join(", ")} · not saved yet` : "Not saved yet"}
								dirty={isDirty(NEW)}
								mono={Boolean(drafts[NEW].name)}
							/>
						)}
						{visible.map((command) => {
							const shown = drafts[command.name] ?? command;
							return (
								<ListItem
									key={command.name}
									selected={selected === command.name}
									onClick={() => select(command.name)}
									icon={shown.mode === "tool" ? <Wrench /> : <MessageSquareText />}
									title={command.name}
									mono
									subtitle={[shown.projects.join(", "), shown.triggers[0] ? `“${shown.triggers[0]}”` : shown.mode === "tool" ? `runs ${shown.tool}` : shown.description].filter(Boolean).join(" · ")}
									dirty={isDirty(command.name)}
								/>
							);
						})}
						{data.commands.length === 0 && !(NEW in drafts) && (
							<p className="px-2.5 py-2 text-xs text-muted-foreground">No voice commands yet.</p>
						)}
						{data.commands.length > 0 && visible.length === 0 && <p className="px-2.5 py-2 text-xs text-muted-foreground">Nothing matches “{query}”.</p>}
					</div>
				</nav>
				<div className="flex min-h-0 min-w-0 flex-1 flex-col">
					{form && selected ? (
						<>
							<div className="@container min-h-0 flex-1 overflow-y-auto">
								<CommandEditor
									key={selected}
									form={form}
									setForm={setForm}
									tools={data.tools}
									projects={data.projects.map((p) => p.key)}
									original={selected === NEW ? null : selected}
									onPending={setPending}
									recipes={selected === NEW && !dirty && <Recipes taken={data.commands.map((command) => command.name)} onPick={startFrom} />}
								/>
							</div>
							<SaveBar
								dirty={dirty || pending}
								busy={busy}
								error={error}
								onRevert={() => {
									setDrafts(({ [selected]: _, ...rest }) => (selected === NEW ? { ...rest, [NEW]: blankCommand() } : rest));
									setError(null);
								}}
								onSave={() => void save()}
								left={selected === NEW
									? <Button variant="ghost" onClick={() => void remove()}><Trash2 /> Discard</Button>
									: <DeleteButton key={selected} label="Delete" confirmLabel={`Delete ${selected}`} busy={deleting} onDelete={() => void remove()} />}
							/>
						</>
					) : (
						<EmptyCommands onNew={() => startNew()} onPick={startFrom} />
					)}
				</div>
			</div>
		</div>
	);
}

function EmptyCommands({ onNew, onPick }: { onNew: () => void; onPick: (form: CommandForm) => void }) {
	return (
		<div className="flex-1 overflow-y-auto">
			<div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center gap-4 p-8 text-center">
				<div className="flex max-w-sm flex-col gap-1">
					<p className="text-sm font-medium">Start with one of these</p>
					<p className="text-[13px] text-muted-foreground">Pick a phrase to see what it does and change it before you save.</p>
				</div>
				<Recipes taken={[]} onPick={onPick} />
				<Button variant="outline" size="sm" onClick={onNew}>
					<Plus /> Write your own
				</Button>
			</div>
		</div>
	);
}

function CommandEditor({ form, setForm, tools, projects, original, onPending, recipes }: {
	form: CommandForm;
	setForm: (form: CommandForm) => void;
	tools: ToolInfo[];
	projects: string[];
	original: string | null;
	onPending: (pending: boolean) => void;
	recipes: React.ReactNode;
}) {
	const [otherProject, setOtherProject] = useState("");
	const promptRef = useRef<HTMLTextAreaElement>(null);
	const set = (patch: Partial<CommandForm>) => setForm({ ...form, ...patch });
	const tool = tools.find((t) => t.name === form.tool);
	// A command can't run another command. The saved tool stays listed when the server can't be asked.
	const pickable = tools.filter((t) => t.name !== original);
	const unlisted = form.tool && !pickable.some((t) => t.name === form.tool) ? form.tool : null;
	const mentioned = useMemo(() => tools.filter((t) => new RegExp(`\\b${t.name}\\b`).test(form.prompt)), [tools, form.prompt]);
	const issues = placeholderIssues(form);
	const chosen = cleanProjects(form);
	const declared = [...(chosen.length ? ["project"] : []), ...form.params.map((param) => param.name).filter((name) => name && !(chosen.length && name === "project"))];
	const projectOptions = [...new Set([...projects.map((p) => p.trim()).filter(Boolean), ...chosen])];
	const toggleProject = (name: string) =>
		set({ projects: chosen.includes(name) ? chosen.filter((p) => p !== name) : [...chosen, name] });
	function addOtherProject() {
		const name = otherProject.trim();
		if (name && !chosen.includes(name)) set({ projects: [...chosen, name] });
		setOtherProject("");
	}
	const yaml = useMemo(() => stringify({ [form.name || "new-command"]: formToCommand(form) }, { lineWidth: 88 }), [form]);

	function pickTool(name: string) {
		const next = tools.find((t) => t.name === name);
		// Arguments both tools take carry over.
		set({ tool: name, args: form.args.filter((arg) => next?.params.includes(arg.key)).map((arg) => ({ ...arg, type: next?.info[arg.key]?.type ?? arg.type })) });
	}

	// A new command takes its name from the first phrase.
	const setTriggers = (triggers: string[]) => set({ triggers, ...(!original && !form.name && triggers[0] ? { name: commandName(triggers[0]) } : {}) });
	const addParams = (names: string[]) => set({ params: [...form.params, ...names.map((name) => ({ name, description: paramDescription(name), optional: false }))] });

	function insert(text: string) {
		const area = promptRef.current;
		const start = area?.selectionStart ?? form.prompt.length;
		const end = area?.selectionEnd ?? form.prompt.length;
		set({ prompt: form.prompt.slice(0, start) + text + form.prompt.slice(end) });
		requestAnimationFrame(() => {
			area?.focus();
			area?.setSelectionRange(start + text.length, start + text.length);
		});
	}

	const updateParam = (index: number, patch: Partial<CommandForm["params"][number]>) =>
		set({ params: form.params.map((param, i) => (i === index ? { ...param, ...patch } : param)) });

	return (
		<div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-5 @lg:px-8 @lg:py-6">
			{recipes && (
				<section className="flex flex-col gap-2">
					<h2 className="px-1 text-[13px] font-semibold">Start from an example</h2>
					{recipes}
				</section>
			)}
			<Group title="Command">
				<Row label="Name" htmlFor="cmd-name" hint={original ? "The tool name the assistant calls." : "Filled from the first phrase if you leave it blank."}>
					<Input id="cmd-name" className="w-60 max-w-full font-mono" value={form.name} onChange={(e) => set({ name: e.target.value.replace(/\s+/g, "-") })} placeholder="standup" autoFocus={!original} />
				</Row>
				<Row label="Description" htmlFor="cmd-desc" hint="The assistant reads this to decide when to call the command." stacked>
					<Input id="cmd-desc" value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Summarize every running task." />
				</Row>
				<Row
					label="Projects"
					hint={
						chosen.length === 0 ? "Works on any project. Pick some to tie the command to them." :
						chosen.length === 1 ? <>Fills <code className="font-mono">{"{project}"}</code> and the tool's project argument, so you don't have to say it.</> :
						<>The assistant picks one of these from what you say and fills <code className="font-mono">{"{project}"}</code> and the tool's project argument with it.</>
					}
					stacked
				>
					<div role="group" aria-label="Projects" className="flex flex-wrap items-center gap-1.5">
						{projectOptions.map((name) => {
							const on = chosen.includes(name);
							return (
								<button
									key={name}
									type="button"
									aria-pressed={on}
									onClick={() => toggleProject(name)}
									className={cn(
										"inline-flex h-7 items-center gap-1 rounded-full border px-3 font-mono text-[12.5px]",
										on ? "border-primary/40 bg-primary/12 text-primary" : "text-muted-foreground hover:bg-muted",
									)}
								>
									{on && <Check className="-ml-1 size-3.5" />}
									{name}
								</button>
							);
						})}
						<CommitInput
							aria-label="Add another project"
							className="h-7 w-60 max-w-full rounded-full px-3 text-[13px]"
							placeholder={projectOptions.length ? "Another repo, then Return" : "Repo name, then Return"}
							value={otherProject}
							onChange={setOtherProject}
							onCommit={addOtherProject}
							onPending={onPending}
						/>
					</div>
				</Row>
			</Group>

			<Group title="Listen for">
				<Row label="Trigger phrases" hint={<>Say any of these in voice mode. Write a spoken param as <code className="font-mono">&lt;name&gt;</code>.</>} stacked>
					<ChipInput
						values={form.triggers}
						onChange={setTriggers}
						onPending={onPending}
						label="Add phrase"
						placeholder={form.triggers.length ? "Add another, then Return" : "e.g. standup, then Return"}
					/>
					{issues.spoken.length > 0 && (
						<div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
							{issues.spoken.map((name) => `<${name}>`).join(", ")} {issues.spoken.length === 1 ? "isn't" : "aren't"} passed on yet.
							<Button size="xs" variant="outline" onClick={() => addParams(issues.spoken)}>
								<Plus /> Add {issues.spoken.length === 1 ? "param" : "params"}
							</Button>
						</div>
					)}
				</Row>
				<Row label="Params" hint={<>Filled from what you say. Reference one as <code className="font-mono">{"{name}"}</code> in the prompt or arguments.</>} stacked>
					{form.params.length > 0 && (
						<div className="flex flex-col gap-1.5">
							<div className="hidden grid-cols-[9rem_minmax(0,1fr)_5.5rem_1.75rem] gap-2 px-0.5 text-[11px] font-medium text-muted-foreground @lg:grid">
								<span>Name</span>
								<span>Description</span>
								<span>Optional</span>
								<span />
							</div>
							{form.params.map((param, index) => (
								// Narrow: name, Optional and remove on one line, the description under them.
								<div key={index} className="grid grid-cols-[minmax(0,1fr)_auto_1.75rem] items-center gap-2 @lg:grid-cols-[9rem_minmax(0,1fr)_5.5rem_1.75rem]">
									<Input aria-label="Param name" className="col-start-1 row-start-1 font-mono" value={param.name} placeholder="project" onChange={(e) => updateParam(index, { name: e.target.value })} />
									<Input aria-label="Param description" className="col-span-full row-start-2 @lg:col-span-1 @lg:col-start-2 @lg:row-start-1" value={param.description} placeholder="Orca project name" onChange={(e) => updateParam(index, { description: e.target.value })} />
									<label className="col-start-2 row-start-1 flex items-center gap-1.5 text-xs text-muted-foreground @lg:col-start-3">
										<Switch aria-label={`${param.name || "Param"} is optional`} checked={param.optional} onCheckedChange={(optional) => updateParam(index, { optional })} />
										<span className="@lg:hidden">Optional</span>
									</label>
									<Button variant="ghost" size="icon-sm" className="col-start-3 row-start-1 @lg:col-start-4" aria-label="Remove param" onClick={() => set({ params: form.params.filter((_, i) => i !== index) })}>
										<Trash2 />
									</Button>
								</div>
							))}
						</div>
					)}
					<Button variant="outline" size="sm" className="self-start" onClick={() => set({ params: [...form.params, { name: "", description: "", optional: false }] })}>
						<Plus /> Add param
					</Button>
				</Row>
			</Group>

			<Group title="Then">
				<Row label="When triggered">
					<Segmented
						label="When triggered"
						value={form.mode}
						onChange={(mode) => set({ mode })}
						options={[
							{ value: "prompt", label: <><MessageSquareText /> Give a prompt</> },
							{ value: "tool", label: <><Wrench /> Run a tool</> },
						]}
					/>
				</Row>
				{form.mode === "tool" && (
					<Row label="Tool" hint={tool ? `${tool.description}${tool.needsApproval ? " The assistant still asks you before it runs." : ""}` : "Every tool Earpiece offers, with its approval rule."} stacked>
						<Select value={form.tool} onValueChange={pickTool}>
							<SelectTrigger className="w-full max-w-md font-mono">
								<SelectValue placeholder="Pick a tool" />
							</SelectTrigger>
							<SelectContent position="popper" className="max-h-80">
								{pickable.map((t) => {
									const tag = toolTag(t);
									return (
										<SelectItem key={t.name} value={t.name} className="font-mono">
											{t.name}
											<span className={cn("ml-2 font-sans text-xs", tag.text)}>{tag.label}</span>
										</SelectItem>
									);
								})}
								{unlisted && <SelectItem value={unlisted} className="font-mono">{unlisted}</SelectItem>}
								{pickable.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">Couldn't list the tools. Status shows why.</p>}
							</SelectContent>
						</Select>
						{form.tool && <ToolArgs key={form.tool} form={form} tool={tool} set={set} />}
					</Row>
				)}
				<Row
					label={form.mode === "tool" ? "Prompt (optional)" : "Prompt"}
					htmlFor="cmd-prompt"
					hint={form.mode === "tool" ? "Added after the tool's output for the assistant to follow." : "The assistant follows it with the tools it already has."}
					stacked
				>
					{declared.length > 0 && (
						<div className="flex flex-wrap items-center gap-1.5">
							<span className="text-xs text-muted-foreground">Insert</span>
							{declared.map((name) => (
								<button key={name} type="button" onClick={() => insert(`{${name}}`)} className="rounded-md border px-1.5 py-0.5 font-mono text-[11.5px] hover:bg-muted">
									{`{${name}}`}
								</button>
							))}
						</div>
					)}
					<Textarea
						ref={promptRef}
						id="cmd-prompt"
						className="min-h-28 leading-relaxed"
						value={form.prompt}
						onChange={(e) => set({ prompt: e.target.value })}
						placeholder="Call tasks, then check_in on anything waiting on me. One sentence per task."
					/>
					{mentioned.length > 0 && (
						<div className="flex flex-wrap items-center gap-1.5">
							<span className="text-xs text-muted-foreground">Names</span>
							{mentioned.map((t) => {
								const tag = toolTag(t);
								return (
									<Chip key={t.name} tone={tag.tone}>
										{t.name} <span className="font-sans opacity-80">{tag.label}</span>
									</Chip>
								);
							})}
						</div>
					)}
				</Row>
			</Group>

			{issues.undeclared.length > 0 && (
				<Callout tone="warn">
					<p>
						{issues.undeclared.map((name) => `{${name}}`).join(", ")} {issues.undeclared.length === 1 ? "isn't a declared param" : "aren't declared params"}, so earpiece check will refuse this command.
					</p>
					<Button
						size="xs"
						variant="outline"
						className="mt-2"
						onClick={() => addParams(issues.undeclared)}
					>
						<Plus /> Add {issues.undeclared.length === 1 ? "param" : "params"}
					</Button>
				</Callout>
			)}
			{issues.unused.length > 0 && (
				<Callout tone="info">
					{issues.unused.join(", ")} {issues.unused.length === 1 ? "is declared but not used" : "are declared but not used"} in a trigger, the prompt or an argument.
				</Callout>
			)}

			<Disclosure title="YAML" hint="what Save writes under commands">
				<pre className="overflow-x-auto rounded-xl border bg-muted/40 px-4 py-3 font-mono text-xs leading-relaxed">{yaml}</pre>
			</Disclosure>
		</div>
	);
}
