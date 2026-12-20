import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { CommandForm, ProjectForm, SaveResult, SettingsData, ToolInfo } from "../../shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { StateIcon } from "@/components/status";
import { cn } from "@/lib/utils";
import { api } from "../rpc";

const blankCommand = (): CommandForm => ({ name: "", description: "", triggers: [], params: [], mode: "prompt", prompt: "", tool: "", args: [] });

export default function Settings() {
	const [data, setData] = useState<SettingsData | null>(null);
	const [restart, setRestart] = useState(false);
	const reload = () => api.settings({}).then(setData);
	useEffect(() => void reload(), []);

	function saved(result: SaveResult) {
		if (!result.ok) return false;
		toast.success(result.message);
		if (result.restartNeeded) setRestart(true);
		void reload();
		return true;
	}

	if (!data) {
		return (
			<div className="flex h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
				<Loader2 className="size-4 animate-spin" /> Loading config…
			</div>
		);
	}

	return (
		<div className="flex h-screen flex-col">
			<Tabs defaultValue="commands" className="flex min-h-0 flex-1 flex-col gap-0">
				<div className="flex shrink-0 flex-col items-center gap-2 border-b bg-muted/40 px-4 pt-3 pb-2.5">
					<p className="text-[13px] font-semibold">Earpiece settings</p>
					<TabsList>
						<TabsTrigger value="general">General</TabsTrigger>
						<TabsTrigger value="commands">Voice commands</TabsTrigger>
						<TabsTrigger value="adapters">Adapters</TabsTrigger>
						<TabsTrigger value="projects">Projects</TabsTrigger>
						<TabsTrigger value="instructions">Instructions</TabsTrigger>
					</TabsList>
				</div>
				{data.error && <Banner tone="fail">{data.error}</Banner>}
				{restart && <RestartBanner onDone={() => setRestart(false)} />}
				<TabsContent value="general" className="min-h-0 flex-1 overflow-y-auto">
					<General data={data} onSaved={saved} />
				</TabsContent>
				<TabsContent value="commands" className="flex min-h-0 flex-1">
					<Commands data={data} onSaved={saved} />
				</TabsContent>
				<TabsContent value="adapters" className="min-h-0 flex-1 overflow-y-auto">
					<Adapters data={data} onSaved={saved} />
				</TabsContent>
				<TabsContent value="projects" className="min-h-0 flex-1 overflow-y-auto">
					<Projects data={data} onSaved={saved} />
				</TabsContent>
				<TabsContent value="instructions" className="min-h-0 flex-1 overflow-y-auto">
					<Instructions data={data} onSaved={saved} />
				</TabsContent>
			</Tabs>
		</div>
	);
}

function Banner({ tone, children, action }: { tone: "warn" | "fail" | "ok"; children: React.ReactNode; action?: React.ReactNode }) {
	return (
		<div className={cn("flex shrink-0 items-center gap-3 border-b px-5 py-2.5 text-[13px]", tone === "warn" && "bg-warn-surface", tone === "fail" && "bg-destructive/10 text-destructive")}>
			<StateIcon state={tone} />
			<span className="min-w-0 flex-1 break-words whitespace-pre-wrap">{children}</span>
			{action}
		</div>
	);
}

function RestartBanner({ onDone }: { onDone: () => void }) {
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	return (
		<Banner
			tone="warn"
			action={
				<div className="flex items-center gap-2">
					{confirming && <span className="text-xs">Open conversations reload.</span>}
					<Button
						size="sm"
						variant={confirming ? "destructive" : "outline"}
						disabled={busy}
						onClick={async () => {
							if (!confirming) return setConfirming(true);
							setBusy(true);
							const result = await api.runAction({ id: "restart-claude" });
							setBusy(false);
							(result.ok ? toast.success : toast.error)(result.message);
							if (result.ok) onDone();
							setConfirming(false);
						}}
					>
						{busy && <Loader2 className="animate-spin" />}
						{confirming ? "Restart now" : "Restart Claude Desktop…"}
					</Button>
				</div>
			}
		>
			Saved to config.yaml. Claude Desktop loads it on restart.
		</Banner>
	);
}

// ---------- voice commands ----------
function Commands({ data, onSaved }: { data: SettingsData; onSaved: (result: SaveResult) => boolean }) {
	const [selected, setSelected] = useState<string | null>(data.commands[0]?.name ?? null);
	const [draft, setDraft] = useState<CommandForm | null>(data.commands[0] ?? null);
	const [isNew, setIsNew] = useState(false);

	function select(name: string) {
		setSelected(name);
		setIsNew(false);
		setDraft(data.commands.find((command) => command.name === name) ?? null);
	}

	return (
		<>
			<nav className="flex w-60 shrink-0 flex-col gap-0.5 overflow-y-auto border-r bg-muted/30 px-2.5 py-3" aria-label="Voice commands">
				{data.commands.map((command) => (
					<button
						key={command.name}
						onClick={() => select(command.name)}
						className={cn("rounded-lg px-2.5 py-2 text-left", !isNew && selected === command.name ? "bg-primary/12" : "hover:bg-muted")}
					>
						<span className="block truncate text-[13px] font-medium">{command.name}</span>
						<span className="block truncate text-xs text-muted-foreground">
							{command.triggers[0] ? `“${command.triggers[0]}”` : command.mode === "tool" ? `runs ${command.tool}` : command.description}
						</span>
					</button>
				))}
				<Button
					variant="ghost"
					className="mt-1 justify-start text-primary"
					onClick={() => {
						setIsNew(true);
						setSelected(null);
						setDraft(blankCommand());
					}}
				>
					<Plus /> New command
				</Button>
			</nav>
			<div className="min-w-0 flex-1 overflow-y-auto">
				{draft ? (
					<CommandEditor
						key={isNew ? "new" : selected}
						initial={draft}
						original={isNew ? null : selected}
						tools={data.tools}
						onSaved={(result, name) => {
							if (!onSaved(result)) return;
							setIsNew(false);
							setSelected(name);
						}}
						onDeleted={(result) => {
							if (onSaved(result)) {
								setSelected(null);
								setDraft(null);
							}
						}}
					/>
				) : (
					<p className="p-8 text-sm text-muted-foreground">No voice commands yet. Add one, or copy a recipe from config.example.yaml.</p>
				)}
			</div>
		</>
	);
}

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
	return (
		<div className="grid grid-cols-[130px_minmax(0,1fr)] items-start gap-4">
			{htmlFor ? (
				<Label htmlFor={htmlFor} className="justify-end pt-2 text-right text-muted-foreground">
					{label}
				</Label>
			) : (
				<span className="pt-2 text-right text-sm text-muted-foreground">{label}</span>
			)}
			<div className="flex min-w-0 flex-col gap-1.5">
				{children}
				{hint && <p className="text-xs text-muted-foreground">{hint}</p>}
			</div>
		</div>
	);
}

function CommandEditor({ initial, original, tools, onSaved, onDeleted }: {
	initial: CommandForm;
	original: string | null;
	tools: ToolInfo[];
	onSaved: (result: SaveResult, name: string) => void;
	onDeleted: (result: SaveResult) => void;
}) {
	const [form, setForm] = useState(initial);
	const [phrase, setPhrase] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const set = (patch: Partial<CommandForm>) => setForm((current) => ({ ...current, ...patch }));
	const tool = tools.find((t) => t.name === form.tool);
	const mentioned = useMemo(() => tools.filter((t) => new RegExp(`\\b${t.name}\\b`).test(form.prompt)), [tools, form.prompt]);
	const pickable = tools.filter((t) => t.name !== original);

	function pickTool(name: string) {
		const next = tools.find((t) => t.name === name);
		const keep = new Map(form.args.map((arg) => [arg.key, arg.value]));
		set({ tool: name, args: (next?.params ?? []).map((key) => ({ key, value: keep.get(key) ?? "" })) });
	}

	function addPhrase() {
		const value = phrase.trim();
		if (value && !form.triggers.includes(value)) set({ triggers: [...form.triggers, value] });
		setPhrase("");
	}

	async function save() {
		setBusy(true);
		setError(null);
		const result = await api.saveCommand({ original, form: { ...form, args: form.args.filter((arg) => arg.value !== "") } });
		setBusy(false);
		if (!result.ok) setError(result.error);
		onSaved(result, form.name);
	}

	return (
		<div className="flex flex-col gap-4 px-8 py-6">
			<Field label="Name" htmlFor="cmd-name" hint="Becomes the tool name the assistant calls.">
				<Input id="cmd-name" className="max-w-xs font-mono" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="standup" />
			</Field>
			<Field label="Description" htmlFor="cmd-desc">
				<Input id="cmd-desc" value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Summarize every running task." />
			</Field>
			<Field label="Trigger phrases">
				<div className="flex flex-wrap items-center gap-1.5">
					{form.triggers.map((trigger) => (
						<span key={trigger} className="inline-flex h-7 items-center gap-1 rounded-full bg-muted pr-1 pl-3 text-[13px]">
							{trigger}
							<Button variant="ghost" size="icon-xs" className="rounded-full" aria-label={`Remove ${trigger}`} onClick={() => set({ triggers: form.triggers.filter((t) => t !== trigger) })}>
								<X />
							</Button>
						</span>
					))}
					<Input
						aria-label="Add phrase"
						className="h-7 w-48"
						placeholder="Add phrase, then Return"
						value={phrase}
						onChange={(e) => setPhrase(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								addPhrase();
							}
						}}
						onBlur={addPhrase}
					/>
				</div>
			</Field>
			<Field label="When triggered">
				<div role="radiogroup" aria-label="When triggered" className="inline-flex self-start rounded-lg bg-muted p-0.5">
					{(["prompt", "tool"] as const).map((mode) => (
						<button
							key={mode}
							role="radio"
							aria-checked={form.mode === mode}
							onClick={() => set({ mode })}
							className={cn("h-7 rounded-md px-3.5 text-[13px]", form.mode === mode ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}
						>
							{mode === "prompt" ? "Give the assistant a prompt" : "Run a tool"}
						</button>
					))}
				</div>
			</Field>
			{form.mode === "tool" && (
				<>
					<Field label="Tool" hint={tool ? `${tool.description}${tool.needsApproval ? " The assistant still asks you before it runs." : ""}` : undefined}>
						<Select value={form.tool} onValueChange={pickTool}>
							<SelectTrigger className="max-w-sm font-mono">
								<SelectValue placeholder="Pick a tool" />
							</SelectTrigger>
							<SelectContent>
								{pickable.map((t) => (
									<SelectItem key={t.name} value={t.name} className="font-mono">
										{t.name}
										<span className={cn("ml-2 font-sans text-xs", t.readOnly ? "text-ok" : t.needsApproval ? "text-warn" : "text-muted-foreground")}>
											{t.readOnly ? "read-only" : t.needsApproval ? "needs approval" : ""}
										</span>
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</Field>
					{form.args.length > 0 && (
						<Field label="Arguments" hint="Leave blank to let the assistant fill it. Use {param} to pass a param through.">
							<div className="flex flex-col gap-2">
								{form.args.map((arg, index) => (
									<div key={arg.key} className="grid grid-cols-[140px_minmax(0,1fr)] items-center gap-2">
										<Label htmlFor={`arg-${arg.key}`} className="font-mono text-xs">
											{arg.key}
											{tool?.required.includes(arg.key) && <span className="text-destructive">*</span>}
										</Label>
										<Input
											id={`arg-${arg.key}`}
											value={arg.value}
											onChange={(e) => set({ args: form.args.map((a, i) => (i === index ? { ...a, value: e.target.value } : a)) })}
										/>
									</div>
								))}
							</div>
						</Field>
					)}
				</>
			)}
			<Field
				label={form.mode === "tool" ? "Prompt (optional)" : "Prompt"}
				htmlFor="cmd-prompt"
				hint={form.mode === "tool" ? "Added after the tool's output for the assistant to follow." : "Read-only. The assistant follows it with the tools it already has. Use {name} for a param."}
			>
				<Textarea id="cmd-prompt" rows={4} value={form.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder="Call tasks, then check_in on anything waiting on me." />
			</Field>
			<Field label="Params">
				<div className="flex flex-col gap-2">
					{form.params.map((param, index) => (
						<div key={index} className="flex items-center gap-2">
							<Input aria-label="Param name" className="w-36 font-mono" value={param.name} placeholder="project" onChange={(e) => set({ params: form.params.map((p, i) => (i === index ? { ...p, name: e.target.value } : p)) })} />
							<Input aria-label="Param description" className="flex-1" value={param.description} placeholder="Orca project name" onChange={(e) => set({ params: form.params.map((p, i) => (i === index ? { ...p, description: e.target.value } : p)) })} />
							<label className="flex items-center gap-1.5 text-xs text-muted-foreground">
								<Switch size="sm" checked={param.optional} onCheckedChange={(optional) => set({ params: form.params.map((p, i) => (i === index ? { ...p, optional } : p)) })} />
								Optional
							</label>
							<Button variant="ghost" size="icon-sm" aria-label="Remove param" onClick={() => set({ params: form.params.filter((_, i) => i !== index) })}>
								<Trash2 />
							</Button>
						</div>
					))}
					<Button variant="outline" size="sm" className="self-start" onClick={() => set({ params: [...form.params, { name: "", description: "", optional: false }] })}>
						Add param
					</Button>
				</div>
			</Field>
			{mentioned.length > 0 && (
				<div className="flex flex-col gap-2 border-t pt-4">
					<p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Tools this prompt names</p>
					<div className="flex flex-wrap gap-2">
						{mentioned.map((t) => (
							<span key={t.name} className="rounded-md bg-muted px-2.5 py-1 font-mono text-xs">
								{t.name}{" "}
								<span className={t.readOnly ? "text-ok" : t.needsApproval ? "text-warn" : "text-muted-foreground"}>
									{t.readOnly ? "read-only" : t.needsApproval ? "needs approval" : "changes things"}
								</span>
							</span>
						))}
					</div>
				</div>
			)}
			{error && (
				<div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-[13px] text-destructive">
					<StateIcon state="fail" className="mt-0.5" />
					<span className="break-words whitespace-pre-wrap">{error}</span>
				</div>
			)}
			<div className="flex items-center gap-2 border-t pt-4">
				{original && (
					<Button
						variant={confirmDelete ? "destructive" : "ghost"}
						onClick={async () => {
							if (!confirmDelete) return setConfirmDelete(true);
							onDeleted(await api.deleteCommand({ name: original }));
						}}
					>
						<Trash2 /> {confirmDelete ? `Delete ${original}` : "Delete"}
					</Button>
				)}
				<span className="flex-1 text-xs text-muted-foreground">Save runs earpiece check on a copy first. A failed check changes nothing.</span>
				<Button variant="outline" onClick={() => setForm(initial)}>
					Revert
				</Button>
				<Button onClick={() => void save()} disabled={busy}>
					{busy && <Loader2 className="animate-spin" />}
					Save
				</Button>
			</div>
		</div>
	);
}

// ---------- other tabs ----------
function SaveRow({ busy, onSave, error }: { busy: boolean; onSave: () => void; error: string | null }) {
	return (
		<div className="flex flex-col gap-3 border-t pt-4">
			{error && <p className="text-[13px] break-words whitespace-pre-wrap text-destructive">{error}</p>}
			<Button className="self-end" disabled={busy} onClick={onSave}>
				{busy && <Loader2 className="animate-spin" />}
				Save
			</Button>
		</div>
	);
}

function useSave(onSaved: (result: SaveResult) => boolean) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	async function save(params: Parameters<typeof api.saveSettings>[0]) {
		setBusy(true);
		setError(null);
		const result = await api.saveSettings(params);
		setBusy(false);
		if (!result.ok) setError(result.error);
		onSaved(result);
	}
	return { busy, error, save };
}

function General({ data, onSaved }: { data: SettingsData; onSaved: (result: SaveResult) => boolean }) {
	const [minutes, setMinutes] = useState(String(data.awayMinutes));
	const [login, setLogin] = useState(data.launchAtLogin);
	const { busy, error, save } = useSave(onSaved);
	return (
		<div className="flex max-w-2xl flex-col gap-5 px-8 py-6">
			<Field label="Away after" htmlFor="away" hint="On call ends when you touch the keyboard or mouse after this long idle. The away report opens then.">
				<div className="flex items-center gap-2">
					<Input id="away" type="number" min={1} className="w-20" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
					<span className="text-sm text-muted-foreground">minutes</span>
				</div>
			</Field>
			<Field label="Launch at login" hint="Adds a login item through System Events. macOS asks once for permission.">
				<Switch checked={login} onCheckedChange={setLogin} aria-label="Launch at login" />
			</Field>
			<Field label="Config file">
				<p className="pt-2 font-mono text-xs break-all text-muted-foreground">{data.configPath}</p>
			</Field>
			<SaveRow busy={busy} error={error} onSave={() => void save({ awayMinutes: Number(minutes) || 5, launchAtLogin: login })} />
		</div>
	);
}

function Adapters({ data, onSaved }: { data: SettingsData; onSaved: (result: SaveResult) => boolean }) {
	const [freefall, setFreefall] = useState(data.freefall);
	const { busy, error, save } = useSave(onSaved);
	return (
		<div className="flex max-w-3xl flex-col gap-5 px-8 py-6">
			<ul className="divide-y rounded-lg border">
				{data.adapters.filter((adapter) => adapter.name !== "command").map((adapter) => (
					<li key={adapter.name} className="flex flex-col gap-1 px-4 py-3">
						<div className="flex items-baseline justify-between gap-2">
							<p className="text-sm font-medium">{adapter.label}</p>
							<span className="font-mono text-xs text-muted-foreground">{adapter.bin}</span>
						</div>
						<p className="text-xs break-words text-muted-foreground">{adapter.actions.map((action) => `${adapter.name}_${action}`).join(", ")}</p>
					</li>
				))}
				{data.adapters.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Couldn't list adapters. Check that Earpiece is registered.</li>}
			</ul>
			<div className="flex items-start justify-between gap-6 rounded-lg border px-4 py-3">
				<div className="flex flex-col gap-1">
					<Label htmlFor="freefall">Freefall screen access</Label>
					<p className="text-xs text-muted-foreground">
						Lets the assistant read the screen and run approved desktop tasks through freefall mcp. Screen access can send a JPEG to the assistant or frames to Freefall's model, even in a dry run.
					</p>
				</div>
				<Switch id="freefall" checked={freefall} onCheckedChange={setFreefall} />
			</div>
			<SaveRow busy={busy} error={error} onSave={() => void save({ freefall })} />
		</div>
	);
}

function Projects({ data, onSaved }: { data: SettingsData; onSaved: (result: SaveResult) => boolean }) {
	const [projects, setProjects] = useState<ProjectForm[]>(data.projects);
	const { busy, error, save } = useSave(onSaved);
	const update = (index: number, patch: Partial<ProjectForm>) => setProjects((list) => list.map((p, i) => (i === index ? { ...p, ...patch } : p)));
	return (
		<div className="flex max-w-4xl flex-col gap-4 px-8 py-6">
			<p className="text-[13px] text-muted-foreground">Overrides per Orca repo name, ID or path. Blank fields use the global defaults.</p>
			{projects.map((project, index) => (
				<div key={index} className="flex flex-col gap-3 rounded-lg border px-4 py-3">
					<div className="flex items-center gap-2">
						<Input aria-label="Project" className="max-w-xs font-mono" placeholder="my-app" value={project.key} onChange={(e) => update(index, { key: e.target.value })} />
						<span className="flex-1" />
						<Button variant="ghost" size="icon-sm" aria-label="Remove project" onClick={() => setProjects((list) => list.filter((_, i) => i !== index))}>
							<Trash2 />
						</Button>
					</div>
					<Field label="Default agent" htmlFor={`agent-${index}`}>
						<Input id={`agent-${index}`} placeholder="codex" value={project.defaultAgent} onChange={(e) => update(index, { defaultAgent: e.target.value })} />
					</Field>
					<Field label="Launch command" htmlFor={`launch-${index}`} hint="Runs in the worktree through your login shell, with the prompt as one argument.">
						<Input id={`launch-${index}`} className="font-mono" value={project.launchCommand} onChange={(e) => update(index, { launchCommand: e.target.value })} />
					</Field>
					<Field label="Worktree root" htmlFor={`root-${index}`} hint="<name> or {name} places the task's slug.">
						<Input id={`root-${index}`} className="font-mono" placeholder="~/workspace/my-app-wt-<name>" value={project.worktreeRoot} onChange={(e) => update(index, { worktreeRoot: e.target.value })} />
					</Field>
				</div>
			))}
			<Button variant="outline" size="sm" className="self-start" onClick={() => setProjects((list) => [...list, { key: "", defaultAgent: "", launchCommand: "", worktreeRoot: "" }])}>
				<Plus /> Add project
			</Button>
			<SaveRow busy={busy} error={error} onSave={() => void save({ projects })} />
		</div>
	);
}

function Instructions({ data, onSaved }: { data: SettingsData; onSaved: (result: SaveResult) => boolean }) {
	const [text, setText] = useState(data.instructions);
	const [mode, setMode] = useState(data.instructionsMode);
	const { busy, error, save } = useSave(onSaved);
	return (
		<div className="flex max-w-3xl flex-col gap-5 px-8 py-6">
			<Field label="Instructions" htmlFor="instructions" hint="Sent to the assistant when Claude Desktop starts Earpiece.">
				<Textarea id="instructions" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Keep spoken replies to one sentence." />
			</Field>
			<Field label="Mode" hint="Replace drops the built-in instructions, including the approval and target rules. Restate what still matters.">
				<Select value={mode} onValueChange={(value) => setMode(value as "append" | "replace")}>
					<SelectTrigger className="w-56">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="append">Append to built-in</SelectItem>
						<SelectItem value="replace">Replace built-in</SelectItem>
					</SelectContent>
				</Select>
			</Field>
			<SaveRow busy={busy} error={error} onSave={() => void save({ instructions: text, instructionsMode: mode })} />
		</div>
	);
}
