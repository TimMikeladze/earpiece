import { useEffect, useMemo, useState } from "react";
import { AudioLines, ChevronRight, FileCog, FolderGit2, FolderOpen, Loader2, Plus, RotateCw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { CommandForm, ProjectForm, SaveResult, SettingsData, ShowIn } from "../../../shared/types";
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
import { Callout, Chip, Group, ListItem, PaneHeader, Row, SaveBar, Segmented, useDraft, useSaveShortcut } from "./ui";

type PaneProps = { data: SettingsData; active: boolean; onSaved: (result: SaveResult) => boolean; onDirty: (dirty: boolean) => void };

// ---------- General ----------
const SHOW_IN: { value: ShowIn; label: string; saved: string }[] = [
	{ value: "menu-bar", label: "Menu bar", saved: "Earpiece shows in the menu bar only." },
	{ value: "dock", label: "Dock", saved: "Earpiece shows in the Dock only." },
	{ value: "both", label: "Both", saved: "Earpiece shows in the menu bar and the Dock." },
];

export function GeneralPane({ data, onSaved }: PaneProps) {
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
			<PaneHeader title="General" description="How the app behaves on this Mac. These apply right away." />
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
							<ActionButton id="open-config" icon={<FileCog />} label="Open" />
							<ActionButton id="reveal-config" icon={<FolderOpen />} label="Show in Finder" />
						</Row>
						<RestartRow />
					</Group>
				</div>
			</div>
		</div>
	);
}

function ActionButton({ id, icon, label }: { id: "open-config" | "reveal-config"; icon: React.ReactNode; label: string }) {
	return (
		<Button
			variant="outline"
			size="sm"
			onClick={async () => {
				const result = await api.runAction({ id });
				if (!result.ok) toast.error(result.message);
			}}
		>
			{icon} {label}
		</Button>
	);
}

function RestartRow() {
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	return (
		<Row label="Claude Desktop" hint={confirming ? "Open conversations reload." : "Reads config.yaml when it starts Earpiece. Restart it to load a change."}>
			{confirming && (
				<Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
					Cancel
				</Button>
			)}
			<Button
				variant={confirming ? "destructive" : "outline"}
				size="sm"
				disabled={busy}
				onClick={async () => {
					if (!confirming) return setConfirming(true);
					setBusy(true);
					const result = await api.runAction({ id: "restart-claude" });
					setBusy(false);
					setConfirming(false);
					(result.ok ? toast.success : toast.error)(result.message);
				}}
			>
				{busy ? <Loader2 className="animate-spin" /> : <RotateCw />}
				{confirming ? "Restart now" : "Restart…"}
			</Button>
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
				title="Adapters"
				description="The apps Earpiece can drive and the tools each one adds. Binaries come from your PATH or the *_BIN environment variables."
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
							<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
								<div className="flex min-w-0 items-baseline gap-2">
									<p className="text-sm font-semibold">{adapter.label}</p>
									<span className="font-mono text-xs text-muted-foreground">{adapter.name}</span>
								</div>
								<span className="truncate font-mono text-xs text-muted-foreground" title={adapter.bin}>
									{adapter.bin}
								</span>
							</div>
							<div className="flex flex-wrap gap-1.5">
								{adapter.actions.map((action) => {
									const name = `${adapter.name}_${action}`;
									const tool = tools.get(name);
									const tag = toolTag(tool);
									return (
										<Tooltip key={action}>
											<TooltipTrigger asChild>
												<span tabIndex={0}>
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
					{adapters.length === 0 && <Callout tone="info">Couldn't list adapters. Check that Earpiece is registered with Claude Desktop.</Callout>}
				</div>
			</div>
		</div>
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

export function ProjectsPane({ data, active, onSaved, onDirty, onOpenCommand }: PaneProps & { onOpenCommand: (request: CommandRequest) => void }) {
	const { draft: projects, setDraft: setProjects, dirty, revert, adoptNextLoad } = useDraft(data.projects);
	const [selected, setSelected] = useState(0);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	useEffect(() => onDirty(dirty), [dirty]);
	useEffect(() => setSelected((index) => Math.min(index, Math.max(0, projects.length - 1))), [projects.length]);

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
		onSaved(result);
	}
	const problem = projectProblem(projects);
	const update = (patch: Partial<ProjectForm>) => setProjects((list) => list.map((p, i) => (i === selected ? { ...p, ...patch } : p)));
	const unchanged = (p: ProjectForm) => data.projects.some((original) => JSON.stringify(original) === JSON.stringify(p));

	async function save() {
		if (!dirty || busy) return;
		if (problem) return setError(problem);
		setBusy(true);
		setError(null);
		const result = await api.saveSettings({ projects });
		setBusy(false);
		if (!result.ok) return void setError(result.error);
		adoptNextLoad();
		onSaved(result);
	}
	useSaveShortcut(active, () => void save());

	function add() {
		setProjects((list) => [...list, blankProject()]);
		setSelected(projects.length);
	}

	return (
		<div className="flex h-full min-h-0 flex-col">
			<PaneHeader
				title="Projects"
				description="Overrides per Orca repo name, ID or path. A blank field uses the global default."
				actions={
					<Button variant="outline" size="sm" onClick={add}>
						<Plus /> Add project
					</Button>
				}
			/>
			<div className="flex min-h-0 flex-1 flex-col border-t @2xl:flex-row">
				<nav aria-label="Projects" className="flex max-h-40 shrink-0 flex-col gap-0.5 overflow-y-auto border-b bg-muted/25 p-2.5 @2xl:max-h-none @2xl:w-56 @2xl:border-r @2xl:border-b-0 @4xl:w-64">
					{projects.map((p, index) => (
						<ListItem
							key={index}
							selected={index === selected}
							onClick={() => setSelected(index)}
							icon={<FolderGit2 />}
							title={p.key || "Unnamed project"}
							mono={Boolean(p.key)}
							subtitle={[p.defaultAgent || "default agent", p.launchCommand && "own launch command"].filter(Boolean).join(" · ")}
							dirty={!unchanged(p)}
						/>
					))}
					{projects.length === 0 && <p className="px-2.5 py-2 text-xs text-muted-foreground">No overrides. Every project uses the global defaults.</p>}
				</nav>
				<div className="flex min-h-0 min-w-0 flex-1 flex-col">
					<div className="@container min-h-0 flex-1 overflow-y-auto">
						{project ? (
							<div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-5 @lg:px-8 @lg:py-6">
								<Group title="Project">
									<Row label="Project" htmlFor="project-key" hint="Orca repo name, ID or path.">
										<Input id="project-key" className="w-64 max-w-full font-mono" placeholder="my-app" value={project.key} onChange={(e) => update({ key: e.target.value })} autoFocus={!project.key} />
									</Row>
								</Group>
								<Group title="Overrides">
									<Row label="Default agent" htmlFor="project-agent" hint="Used when you don't name one, such as “start a task in my-app”.">
										<Input id="project-agent" className="w-48 max-w-full font-mono" placeholder="global default" value={project.defaultAgent} onChange={(e) => update({ defaultAgent: e.target.value })} />
									</Row>
									<Row label="Launch command" htmlFor="project-launch" hint="Replaces Orca's launcher. Runs in the worktree through your login shell, with the prompt as one argument." stacked>
										<Input id="project-launch" className="font-mono" placeholder="claude-work" value={project.launchCommand} onChange={(e) => update({ launchCommand: e.target.value })} />
									</Row>
									<Row label="Worktree root" htmlFor="project-root" hint={<>Where new worktrees go. <code className="font-mono">&lt;name&gt;</code> or <code className="font-mono">{"{name}"}</code> places the task's slug.</>} stacked>
										<Input id="project-root" className="font-mono" placeholder="~/workspace/my-app-wt-<name>" value={project.worktreeRoot} onChange={(e) => update({ worktreeRoot: e.target.value })} />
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
								{(error || (problem && dirty)) && <Callout tone="fail">{error ?? problem}</Callout>}
							</div>
						) : (
							<div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center">
								<FolderGit2 className="size-8 text-muted-foreground/60" />
								<p className="max-w-sm text-[13px] text-muted-foreground">Add a project to give it its own agent, launch command or worktree folder.</p>
								<Button size="sm" onClick={add}>
									<Plus /> Add project
								</Button>
							</div>
						)}
					</div>
					<SaveBar
						dirty={dirty}
						busy={busy}
						disabled={Boolean(problem)}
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

// ---------- Instructions ----------
export function InstructionsPane({ data, active, onSaved, onDirty }: PaneProps) {
	const source = useMemo(() => ({ text: data.instructions, mode: data.instructionsMode }), [data.instructions, data.instructionsMode]);
	const { draft, setDraft, dirty, revert, adoptNextLoad } = useDraft(source);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	useEffect(() => onDirty(dirty), [dirty]);
	const lines = draft.text ? draft.text.split("\n").length : 0;

	async function save() {
		if (!dirty || busy) return;
		if (draft.mode === "replace" && !draft.text.trim()) return setError("Replace with nothing would leave the assistant without instructions. Write some, or switch to Append.");
		setBusy(true);
		setError(null);
		const result = await api.saveSettings({ instructions: draft.text, instructionsMode: draft.mode });
		setBusy(false);
		if (!result.ok) return void setError(result.error);
		adoptNextLoad();
		onSaved(result);
	}
	useSaveShortcut(active, () => void save());

	return (
		<div className="flex h-full min-h-0 flex-col">
			<PaneHeader
				title="Instructions"
				description="Earpiece doesn't hear you. The assistant picks tools from these instructions and the tool descriptions, so this is where house rules go."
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
					className={cn("min-h-72 flex-1 resize-none [field-sizing:fixed] px-3.5 py-3 text-[13.5px] leading-relaxed")}
					value={draft.text}
					onChange={(e) => setDraft({ ...draft, text: e.target.value })}
					placeholder={'Keep spoken replies to one sentence.\n"The dashboard" means the my-app project.\nAsk before starting more than three tasks at once.'}
				/>
				<p className="text-xs text-muted-foreground">Sent to the assistant when Claude Desktop starts Earpiece.</p>
				{error && <Callout tone="fail">{error}</Callout>}
			</div>
			<SaveBar
				dirty={dirty}
				busy={busy}
				onRevert={() => {
					revert();
					setError(null);
				}}
				onSave={() => void save()}
			/>
		</div>
	);
}
