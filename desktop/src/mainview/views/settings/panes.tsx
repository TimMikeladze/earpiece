import { useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, AudioLines, ChevronRight, FileCog, FolderGit2, FolderOpen, Loader2, Plus, RotateCw, Settings2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { AdapterInfo, CommandForm, DefaultsForm, ProjectForm, SaveResult, SettingsData, ShowIn, Snapshot, UpdateInfo } from "../../../shared/types";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api } from "../../rpc";
import type { CommandRequest } from "./Commands";
import { toolTag } from "./tags";
import { ActionButton, Callout, Chip, Disclosure, Group, ListItem, PaneHeader, Row, same, SaveBar, Segmented, useDraft, useShortcut } from "./ui";

type PaneProps = { data: SettingsData; active: boolean; onSaved: (result: SaveResult) => boolean; onDirty: (dirty: boolean) => void };

// ---------- General ----------
const SHOW_IN: { value: ShowIn; label: string; saved: string }[] = [
	{ value: "menu-bar", label: "Menu bar", saved: "Earpiece shows in the menu bar only." },
	{ value: "dock", label: "Dock", saved: "Earpiece shows in the Dock only." },
	{ value: "both", label: "Both", saved: "Earpiece shows in the menu bar and the Dock." },
];

export function GeneralPane({ data, onSaved, snapshot }: PaneProps & { snapshot: Snapshot | null }) {
	const [login, setLogin] = useState(data.launchAtLogin);
	const [savingLogin, setSavingLogin] = useState(false);
	const [showIn, setShowIn] = useState(data.showIn);
	useEffect(() => setShowIn(data.showIn), [data.showIn]);
	useEffect(() => setLogin(data.launchAtLogin), [data.launchAtLogin]);

	// App settings live in desktop.json, so they apply right away. Nothing to check.
	async function saveLogin(value: boolean) {
		setLogin(value);
		setSavingLogin(true);
		const result = await api.saveSettings({ launchAtLogin: value });
		setSavingLogin(false);
		if (!result.ok) {
			setLogin(!value);
			toast.error(result.error);
		} else onSaved({ ...result, message: value ? "Earpiece opens at login." : "Removed the login item." });
	}

	async function saveShowIn(value: ShowIn) {
		const previous = showIn;
		setShowIn(value);
		const result = await api.saveSettings({ showIn: value });
		if (!result.ok) {
			setShowIn(previous);
			toast.error(result.error);
		} else onSaved({ ...result, message: SHOW_IN.find((option) => option.value === value)!.saved });
	}

	return (
		<div className="flex h-full min-h-0 flex-col">
			<PaneHeader centered title="General" description="How the app behaves on this Mac. Changes apply right away." />
			<div className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto flex max-w-3xl flex-col gap-6 px-5 pb-8 @xl:px-8">
					<Group title="App">
						<Row label="Show in" hint="Clicking either icon opens this window. So does opening Earpiece again from Finder or Spotlight.">
							<Segmented label="Show in" value={showIn} options={SHOW_IN} onChange={(value) => void saveShowIn(value)} />
						</Row>
						<Row label="Launch at login" hint="Adds a login item through System Events. macOS asks once for permission.">
							{savingLogin && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
							<Switch checked={login} disabled={savingLogin} onCheckedChange={(value) => void saveLogin(value)} aria-label="Launch at login" />
						</Row>
					</Group>
					<Group title="Config" description="The other panes edit this file. Each save runs earpiece check on a copy before it replaces the file.">
						<Row label="config.yaml" hint={<span className="font-mono break-all">{data.configPath}</span>}>
							<ActionButton quiet id="open-config" icon={<FileCog />} label="Open" />
							<ActionButton quiet id="reveal-config" icon={<FolderOpen />} label="Show in Finder" />
						</Row>
						{snapshot && (
							<Row label={snapshot.host.name} hint="Reads config.yaml when it starts Earpiece. Restart it to load a change.">
								<ActionButton key={snapshot.host.id} id={snapshot.host.restart} label="Restart…" icon={<RotateCw />} confirm={snapshot.host.restartNote} />
							</Row>
						)}
					</Group>
					<Group title="About">
						<UpdateRow version={data.version} update={snapshot?.update ?? null} />
					</Group>
				</div>
			</div>
		</div>
	);
}

function UpdateRow({ version, update }: { version: string | null; update: UpdateInfo | null }) {
	const [busy, setBusy] = useState(false);
	async function check() {
		setBusy(true);
		const result = await api.checkForUpdate();
		setBusy(false);
		(result.ok ? toast.success : toast.error)(result.message);
	}
	return (
		<Row label={`Earpiece${version ? ` ${version}` : ""}`} hint={update ? `${update.latest} is out. Setup opens in Terminal and restarts this app.` : "Looks for a new version every 6 hours."}>
			{update ? (
				<ActionButton id="run-setup" label="Update" icon={<ArrowDownToLine />} variant="default" />
			) : (
				<Button variant="outline" size="sm" disabled={busy} onClick={() => void check()}>
					{busy ? <Loader2 className="animate-spin" /> : <RotateCw />} Check for updates
				</Button>
			)}
		</Row>
	);
}

// ---------- Adapters ----------
export function AdaptersPane({ data, onSaved }: PaneProps) {
	const [freefall, setFreefall] = useState(data.freefall);
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	useEffect(() => setFreefall(data.freefall), [data.freefall]);
	const tools = useMemo(() => new Map(data.tools.map((tool) => [tool.name, tool])), [data.tools]);
	const adapters = data.adapters.filter((adapter) => adapter.name !== "command");

	async function setScreenAccess(value: boolean) {
		setBusy(true);
		setConfirming(false);
		const result = await api.saveSettings({ freefall: value });
		setBusy(false);
		if (!result.ok) return void toast.error(result.error, { duration: 10_000 });
		setFreefall(value);
		onSaved(result);
	}

	return (
		<div className="flex h-full min-h-0 flex-col">
			<PaneHeader
				centered
				title="Adapters"
				description="The apps Earpiece can drive and the tools each one adds."
				actions={
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
						<span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-ok" /> read-only</span>
						<span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-warn" /> needs approval</span>
						<span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-muted-foreground/50" /> changes things</span>
					</div>
				}
			/>
			<div className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto flex max-w-3xl flex-col gap-6 px-5 pb-8 @xl:px-8">
					<Group title="Screen access">
						<Row
							label="Freefall"
							hint="Lets the assistant read the screen and run approved desktop tasks through freefall mcp."
						>
							{busy && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
							<Switch
								checked={freefall || confirming}
								disabled={busy}
								aria-label="Freefall screen access"
								onCheckedChange={(value) => (value ? setConfirming(true) : void setScreenAccess(false))}
							/>
						</Row>
						{(confirming || freefall) && (
							<div className="px-4 py-3">
								<Callout tone="warn">
									<p>Screen access can send a JPEG of your screen to the assistant, or frames to Freefall's model, even in a dry run.</p>
									{confirming && (
										<div className="mt-2.5 flex gap-2">
											<Button size="xs" onClick={() => void setScreenAccess(true)}>
												Turn on screen access
											</Button>
											<Button size="xs" variant="ghost" onClick={() => setConfirming(false)}>
												Cancel
											</Button>
										</div>
									)}
								</Callout>
							</div>
						)}
					</Group>

					{adapters.map((adapter) => (
						<Group key={adapter.name}>
							<div className="flex flex-col gap-2.5 px-4 py-3">
								<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
									<p className="text-sm font-semibold">{adapter.label}</p>
									<Programs programs={adapter.programs} />
								</div>
								<div className="flex flex-wrap gap-1.5">
									{adapter.actions.map((action) => {
										const name = `${adapter.name}_${action}`;
										const tool = tools.get(name);
										const tag = toolTag(tool);
										return (
											<Tooltip key={action}>
												<TooltipTrigger asChild>
													<span tabIndex={0} className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
														<Chip tone={tag.tone}>{name}</Chip>
													</span>
												</TooltipTrigger>
												<TooltipContent className="max-w-xs">
													<span className="font-medium">{tag.label}.</span> {tool?.description ?? "Not offered by the running server."}
												</TooltipContent>
											</Tooltip>
										);
									})}
								</div>
							</div>
						</Group>
					))}
					{adapters.length === 0 && <Callout tone="info">Couldn't list the adapters. Status shows why.</Callout>}
				</div>
			</div>
		</div>
	);
}

// A voice command that needs a missing program fails while you're away, so it shows here first.
function Programs({ programs }: { programs: AdapterInfo["programs"] }) {
	return (
		<span className="flex min-w-0 flex-wrap gap-x-3 gap-y-0.5 font-mono text-xs">
			{programs.map(({ name, path }) => path
				? <span key={name} className="max-w-72 truncate text-muted-foreground" title={path}>{path}</span>
				: <span key={name} className="font-sans text-warn">{name} isn't installed or isn't on your PATH</span>)}
		</span>
	);
}

// ---------- Projects ----------
const blankProject = (): ProjectForm => ({ key: "", defaultAgent: "", launchCommand: "", worktreeRoot: "" });

function projectProblem(projects: ProjectForm[]) {
	const keys = projects.map((project) => project.key.trim());
	if (keys.some((key) => !key)) return "Every project needs a name, ID or path.";
	const duplicate = keys.find((key, index) => keys.indexOf(key) !== index);
	if (duplicate) return `${duplicate} is listed twice.`;
	return null;
}

type ProjectsDraft = { defaults: DefaultsForm; projects: ProjectForm[] };
const DEFAULTS = -1;

// Brings projects someone else added, changed or removed into a draft that has edits.
function mergeProjects(draft: ProjectsDraft, before: ProjectsDraft, after: ProjectsDraft): ProjectsDraft {
	const old = new Map(before.projects.map((project) => [project.key, project]));
	const now = new Map(after.projects.map((project) => [project.key, project]));
	const kept = draft.projects.flatMap((project) => {
		const untouched = project.original !== undefined && same(project, old.get(project.original));
		return untouched ? now.get(project.original!) ?? [] : project;
	});
	const added = after.projects.filter((project) => !old.has(project.key) && !kept.some((other) => other.key.trim() === project.key));
	return { defaults: same(draft.defaults, before.defaults) ? after.defaults : draft.defaults, projects: [...kept, ...added] };
}

export function ProjectsPane({ data, active, onSaved, onDirty, onOpenCommand }: PaneProps & { onOpenCommand: (request: CommandRequest) => void }) {
	const source = useMemo<ProjectsDraft>(() => ({ defaults: data.defaults, projects: data.projects }), [data.defaults, data.projects]);
	const { draft, setDraft, dirty, revert, markSaved } = useDraft(source, mergeProjects);
	const { projects, defaults } = draft;
	const setProjects = (next: (list: ProjectForm[]) => ProjectForm[]) => {
		setDraft((current) => ({ ...current, projects: next(current.projects) }));
		setError(null);
	};
	const setDefaults = (patch: Partial<DefaultsForm>) => {
		setDraft((current) => ({ ...current, defaults: { ...current.defaults, ...patch } }));
		setError(null);
	};
	const [selected, setSelected] = useState(DEFAULTS);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	useEffect(() => onDirty(dirty), [dirty]);
	useEffect(() => setSelected((index) => Math.min(index, projects.length - 1)), [projects.length]);

	const project = projects[selected] as ProjectForm | undefined;
	const key = project?.key.trim() ?? "";
	// Commands name the project as saved; a rename reaches them on Save.
	const ref = project?.original ?? key;
	const renaming = Boolean(project?.original && key && project.original !== key);
	const matches = (name: string) => name.trim().toLowerCase() === ref.toLowerCase();
	const linked = ref ? data.commands.filter((command) => command.projects.some(matches)) : [];
	const unlinked = ref ? data.commands.filter((command) => !command.projects.some(matches)) : [];
	const [linking, setLinking] = useState(false);

	async function relink(command: CommandForm, projects: string[]) {
		setLinking(true);
		const result = await api.saveCommand({ original: command.name, form: { ...command, projects } });
		setLinking(false);
		if (!result.ok) return void setError(result.error);
		setError(null);
		onSaved({ ...result, message: projects.length > command.projects.length ? `Added ${command.name} to ${ref}.` : `Removed ${command.name} from ${ref}.` });
	}
	const problem = projectProblem(projects);
	const update = (patch: Partial<ProjectForm>) => setProjects((list) => list.map((p, i) => (i === selected ? { ...p, ...patch } : p)));
	const unchanged = (p: ProjectForm) => data.projects.some((original) => JSON.stringify(original) === JSON.stringify(p));

	async function save() {
		if (!dirty || busy) return;
		if (problem) return setError(problem);
		setBusy(true);
		setError(null);
		const result = await api.saveSettings({ defaults, projects, knownProjects: data.projects.map((p) => p.key) });
		setBusy(false);
		if (!result.ok) return void setError(result.error);
		// The reload reads trimmed values and each project's saved name.
		markSaved(draft);
		onSaved(result);
	}
	useShortcut(active, "s", () => void save());
	useShortcut(active, "n", () => add());

	function add() {
		setProjects((list) => [...list, blankProject()]);
		setSelected(projects.length);
	}

	return (
		<div className="flex h-full min-h-0 flex-col">
			<PaneHeader
				title="Projects"
				description="Which agent starts and where it works, for every project or for one."
				actions={
					<Button variant="outline" size="sm" title="Add project (⌘N)" onClick={add}>
						<Plus /> Add project
					</Button>
				}
			/>
			<div className="flex min-h-0 flex-1 flex-col border-t @2xl:flex-row">
				<nav aria-label="Projects" className="flex max-h-40 shrink-0 flex-col gap-0.5 overflow-y-auto border-b bg-muted/25 p-2.5 @2xl:max-h-none @2xl:w-56 @2xl:border-r @2xl:border-b-0 @4xl:w-64">
					<ListItem
						selected={selected === DEFAULTS}
						onClick={() => setSelected(DEFAULTS)}
						icon={<Settings2 />}
						title="All projects"
						subtitle={[defaults.defaultAgent || "Orca's default agent", defaults.projectsRoot || "~/workspace"].join(" · ")}
						dirty={!same(defaults, data.defaults)}
					/>
					{projects.map((p, index) => (
						<ListItem
							key={index}
							selected={index === selected}
							onClick={() => setSelected(index)}
							icon={<FolderGit2 />}
							title={p.key || "Unnamed project"}
							mono={Boolean(p.key)}
							subtitle={[p.defaultAgent || defaults.defaultAgent || "default agent", p.launchCommand && "own launch command"].filter(Boolean).join(" · ")}
							dirty={!unchanged(p)}
						/>
					))}
					{projects.length === 0 && <p className="px-2.5 py-2 text-xs text-muted-foreground">Every project uses these settings. Add one to give it its own.</p>}
				</nav>
				<div className="flex min-h-0 min-w-0 flex-1 flex-col">
					<div className="@container min-h-0 flex-1 overflow-y-auto">
						{selected === DEFAULTS ? (
							<div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-5 @lg:px-8 @lg:py-6">
								<Group title="All projects" description="Used unless a project sets its own.">
									<AgentRow id="default-agent" value={defaults.defaultAgent} placeholder="Orca's default" hint="Starts when you don't name an agent, such as “start a task in my-app”." onChange={(defaultAgent) => setDefaults({ defaultAgent })} />
									<Row label="Projects folder" htmlFor="projects-root" hint="Where “my-app” is looked up for tasks in tmux." stacked>
										<FolderInput id="projects-root" placeholder="~/workspace" value={defaults.projectsRoot} onChange={(projectsRoot) => setDefaults({ projectsRoot })} />
									</Row>
								</Group>
							</div>
						) : project ? (
							<div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-5 @lg:px-8 @lg:py-6">
								<Group title="Project">
									<Row label="Project" htmlFor="project-key" hint="Orca repo name, ID or path.">
										<Input id="project-key" className="w-64 max-w-full font-mono" placeholder="my-app" value={project.key} onChange={(e) => update({ key: e.target.value })} autoFocus={!project.key} />
									</Row>
								</Group>
								<Group title="Overrides">
									<AgentRow id="project-agent" value={project.defaultAgent} placeholder={defaults.defaultAgent || "Orca's default"} hint={`Starts when you don't name an agent, such as “start a task in ${key || "my-app"}”.`} onChange={(defaultAgent) => update({ defaultAgent })} />
									<Row label="Launch command" htmlFor="project-launch" hint="Replaces Orca's launcher. Runs in the worktree through your login shell, with the prompt as one argument." stacked>
										<Input id="project-launch" className="font-mono" placeholder="claude-work" value={project.launchCommand} onChange={(e) => update({ launchCommand: e.target.value })} />
									</Row>
									<Row label="Worktree root" htmlFor="project-root" hint={<>Where new worktrees go. <code className="font-mono">&lt;name&gt;</code> or <code className="font-mono">{"{name}"}</code> places the task's slug.</>} stacked>
										<FolderInput id="project-root" placeholder="~/workspace/my-app-wt-<name>" value={project.worktreeRoot} onChange={(worktreeRoot) => update({ worktreeRoot })} />
									</Row>
								</Group>
								<Group
									title="Voice commands"
									description={
										!ref ? "Name the project to tie voice commands to it." :
										renaming && linked.length ? <>Save renames <span className="font-mono">{project?.original}</span> to <span className="font-mono">{key}</span> in {linked.length === 1 ? "this command" : `these ${linked.length} commands`}.</> :
										<>Commands tied to <span className="font-mono">{ref}</span>, alone or with other projects. Adding or removing one saves it right away.</>
									}
								>
									{linked.map((command) => (
										<div key={command.name} className="flex min-h-12 items-center gap-1 pr-2 first:rounded-t-xl hover:bg-muted/50">
											<button type="button" onClick={() => onOpenCommand({ name: command.name })} className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left">
												<AudioLines className="size-4 shrink-0 text-muted-foreground" />
												<span className="flex min-w-0 flex-1 flex-col">
													<span className="truncate font-mono text-[13px]">{command.name}</span>
													<span className="truncate text-xs text-muted-foreground">
														{[command.projects.length > 1 && `with ${command.projects.filter((name) => !matches(name)).join(", ")}`, command.triggers[0] ? `“${command.triggers[0]}”` : command.description].filter(Boolean).join(" · ")}
													</span>
												</span>
												<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
											</button>
											<Button
												variant="ghost"
												size="icon-sm"
												aria-label={`Remove ${command.name} from ${ref}`}
												title={`Remove from ${ref}`}
												disabled={linking}
												onClick={() => void relink(command, command.projects.filter((name) => !matches(name)))}
											>
												<X />
											</Button>
										</div>
									))}
									<div className="flex flex-wrap items-center gap-2 px-4 py-2.5">
										{linked.length === 0 && <span className="min-w-40 flex-1 text-[13px] text-muted-foreground">No voice commands for this project yet.</span>}
										{unlinked.length > 0 && (
											<Select
												value=""
												disabled={linking}
												onValueChange={(name) => {
													const command = unlinked.find((c) => c.name === name);
													if (command) void relink(command, [...command.projects, ref]);
												}}
											>
												<SelectTrigger size="sm" aria-label="Add an existing command" className={cn("w-52", linked.length > 0 && "ml-auto")}>
													<SelectValue placeholder="Add existing command" />
												</SelectTrigger>
												<SelectContent position="popper">
													{unlinked.map((command) => (
														<SelectItem key={command.name} value={command.name} className="font-mono">
															{command.name}
														</SelectItem>
													))}
												</SelectContent>
											</Select>
										)}
										<Button variant="outline" size="sm" className={cn(linked.length > 0 && unlinked.length === 0 && "ml-auto")} disabled={!ref} onClick={() => onOpenCommand({ project: ref })}>
											<Plus /> New command
										</Button>
									</div>
								</Group>
							</div>
						) : null}
					</div>
					<SaveBar
						dirty={dirty}
						busy={busy}
						error={error}
						onRevert={() => {
							revert();
							setError(null);
						}}
						onSave={() => void save()}
						left={
							project && (
								<Button variant="ghost" onClick={() => setProjects((list) => list.filter((_, i) => i !== selected))}>
									<Trash2 /> Remove
								</Button>
							)
						}
					/>
				</div>
			</div>
		</div>
	);
}

// Orca takes any agent ID; these two are the ones Earpiece also drives on its own.
const AGENTS = [["claude", "Claude Code"], ["codex", "Codex"]] as const;

function AgentRow({ id, value, placeholder, hint, onChange }: { id: string; value: string; placeholder: string; hint: string; onChange: (value: string) => void }) {
	return (
		<Row label="Default agent" htmlFor={id} hint={hint} stacked>
			<div className="flex flex-wrap items-center gap-1.5">
				{AGENTS.map(([agent, label]) => (
					<button
						key={agent}
						type="button"
						aria-pressed={value === agent}
						onClick={() => onChange(value === agent ? "" : agent)}
						className={cn("inline-flex h-8 items-center rounded-lg border px-3 text-[13px]", value === agent ? "border-primary/40 bg-primary/12 text-primary" : "text-muted-foreground hover:bg-muted")}
					>
						{label}
					</button>
				))}
				<Input id={id} className="w-48 max-w-full font-mono" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
			</div>
		</Row>
	);
}

function FolderInput({ id, value, placeholder, onChange }: { id: string; value: string; placeholder: string; onChange: (value: string) => void }) {
	return (
		<div className="flex items-center gap-2">
			<Input id={id} className="min-w-0 flex-1 font-mono" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
			<Button
				variant="outline"
				onClick={async () => {
					const picked = await api.pickFolder(value || "~/workspace");
					if (picked) onChange(picked);
				}}
			>
				<FolderOpen /> Choose…
			</Button>
		</div>
	);
}

// ---------- Instructions ----------
export function InstructionsPane({ data, active, onSaved, onDirty }: PaneProps) {
	const source = useMemo(() => ({ text: data.instructions, mode: data.instructionsMode }), [data.instructions, data.instructionsMode]);
	const { draft, setDraft: setText, dirty, revert, markSaved } = useDraft(source);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	useEffect(() => onDirty(dirty), [dirty]);
	const setDraft = (next: typeof draft) => {
		setText(next);
		setError(null);
	};
	const lines = draft.text ? draft.text.split("\n").length : 0;

	async function save() {
		if (!dirty || busy) return;
		if (draft.mode === "replace" && !draft.text.trim()) return setError("Replace with nothing would leave the assistant without instructions. Write some, or switch to Append.");
		setBusy(true);
		setError(null);
		const result = await api.saveSettings({ instructions: draft.text, instructionsMode: draft.mode });
		setBusy(false);
		if (!result.ok) return void setError(result.error);
		markSaved(draft);
		onSaved({ ...result, message: "Saved the instructions." });
	}
	useShortcut(active, "s", () => void save());

	return (
		<div className="flex h-full min-h-0 flex-col">
			<PaneHeader
				centered
				title="Instructions"
				description="House rules for the assistant: how to answer, what your project names mean, when to ask first."
			/>
			<div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4 overflow-y-auto px-5 pb-6 @xl:px-8">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<Segmented
						label="Instructions mode"
						value={draft.mode}
						onChange={(mode) => setDraft({ ...draft, mode })}
						options={[
							{ value: "append", label: "Append to built-in" },
							{ value: "replace", label: "Replace built-in" },
						]}
					/>
					<span className="text-xs text-muted-foreground tabular-nums">
						{lines} {lines === 1 ? "line" : "lines"} · {draft.text.length} characters
					</span>
				</div>
				{draft.mode === "replace" && (
					<Callout tone="warn">Replace drops the built-in text, including the approval and target rules. Restate whatever of it you still want.</Callout>
				)}
				<Textarea
					aria-label="Instructions"
					className={cn("min-h-60 flex-1 resize-none [field-sizing:fixed] px-3.5 py-3 text-[13.5px] leading-relaxed")}
					value={draft.text}
					onChange={(e) => setDraft({ ...draft, text: e.target.value })}
					placeholder={'Keep spoken replies to one sentence.\n"The dashboard" means the my-app project.\nAsk before starting more than three tasks at once.'}
				/>
				{data.assistantText && (
					<Disclosure title="What the assistant gets" hint="built-in rules, your saved text and your voice commands">
						<pre className="max-h-72 overflow-y-auto rounded-xl border bg-muted/40 px-4 py-3 font-sans text-xs leading-relaxed whitespace-pre-wrap">{data.assistantText}</pre>
					</Disclosure>
				)}
			</div>
			<SaveBar
				dirty={dirty}
				busy={busy}
				error={error}
				onRevert={() => {
					revert();
					setError(null);
				}}
				onSave={() => void save()}
			/>
		</div>
	);
}
