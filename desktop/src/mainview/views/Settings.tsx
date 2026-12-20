import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, AudioLines, Blocks, FolderGit2, Loader2, Phone, RotateCw, ScrollText, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import type { SaveResult, SectionId, SettingsData, UpdateInfo } from "../../shared/types";
import { Button } from "@/components/ui/button";
import { StateIcon } from "@/components/status";
import { cn } from "@/lib/utils";
import { api, useSnapshot } from "../rpc";
import { CommandsPane, type CommandRequest } from "./settings/Commands";
import { AdaptersPane, GeneralPane, InstructionsPane, ProjectsPane } from "./settings/panes";
import { StatusPane } from "./settings/Status";
import appIcon from "../../../icon.iconset/icon_32x32@2x.png";

const SECTIONS = [
	{ id: "status", label: "Status", icon: Phone, tile: "bg-green-600" },
	{ id: "general", label: "General", icon: SlidersHorizontal, tile: "bg-zinc-500" },
	{ id: "commands", label: "Voice commands", icon: AudioLines, tile: "bg-blue-500" },
	{ id: "adapters", label: "Adapters", icon: Blocks, tile: "bg-violet-500" },
	{ id: "projects", label: "Projects", icon: FolderGit2, tile: "bg-emerald-600" },
	{ id: "instructions", label: "Instructions", icon: ScrollText, tile: "bg-orange-500" },
] as const satisfies readonly { id: SectionId; label: string; icon: unknown; tile: string }[];
type Section = SectionId;

type ConfigSection = Exclude<Section, "status">;

// The app's one window. It opens on the section picked last (General at first); a banner points to Status while a check fails.
export default function Settings() {
	const [data, setData] = useState<SettingsData | null>(null);
	const [restart, setRestart] = useState(false);
	const [section, setSectionState] = useState<Section>("general");
	const restored = useRef(false);
	const [dirty, setDirty] = useState<Partial<Record<Section, boolean>>>({});
	const [snapshot] = useSnapshot();
	const [dismissed, setDismissed] = useState<string | null>(null);
	const [commandRequest, setCommandRequest] = useState<CommandRequest | null>(null);
	const notReady = snapshot !== null && !snapshot.ready;
	const update = snapshot?.update && snapshot.update.latest !== dismissed ? snapshot.update : null;
	const reload = () => api.settings({}).then((next) => {
		setData(next);
		// Only the first load restores the section; later reloads follow a save.
		if (!restored.current) {
			restored.current = true;
			setSectionState(next.section);
		}
	});
	function setSection(id: Section) {
		restored.current = true;
		setSectionState(id);
		void api.saveSettings({ section: id });
	}
	useEffect(() => void reload(), []);

	function saved(result: SaveResult) {
		if (!result.ok) return false;
		toast.success(result.message);
		if (result.restartNeeded) setRestart(true);
		void reload();
		return true;
	}

	const counts: Partial<Record<Section, number>> = data ? {
		commands: data.commands.length,
		adapters: data.adapters.filter((adapter) => adapter.name !== "command").length,
		projects: data.projects.length,
	} : {};
	const paneProps = (id: ConfigSection, loaded: SettingsData) => ({
		data: loaded,
		active: section === id,
		onSaved: saved,
		onDirty: (value: boolean) => setDirty((current) => (current[id] === value ? current : { ...current, [id]: value })),
	});

	const notices = (
		<>
			{update && <UpdateCard update={update} onLater={() => setDismissed(update.latest)} />}
			{restart && <RestartCard onDone={() => setRestart(false)} />}
		</>
	);

	return (
		<div className="flex h-screen">
			{/* Under 1024px the sidebar is an icon rail and the cards move to a banner over the pane. */}
			<aside className="flex w-18 shrink-0 flex-col border-r bg-muted/50 lg:w-56 dark:bg-card/60">
				<div className="electrobun-webkit-app-region-drag h-12 shrink-0" />
				<div className="flex items-center justify-center gap-2.5 pb-4 lg:justify-start lg:px-4">
					<img src={appIcon} alt="" className="size-8" />
					<div className="hidden min-w-0 flex-col lg:flex">
						<span className="text-[13px] font-semibold">Earpiece</span>
						<span className="flex items-center gap-1 truncate text-xs text-muted-foreground">
							{!data ? <Loader2 className="size-3 animate-spin" /> : <StateIcon state={data.error ? "fail" : "ok"} className="size-3" />}
							{!data ? "Loading config…" : data.error ? "Config problem" : "config.yaml loaded"}
						</span>
					</div>
				</div>
				<nav aria-label="Sections" className="flex flex-col gap-0.5 px-2 lg:px-2.5">
					{SECTIONS.map(({ id, label, icon: Icon, tile }) => (
						<button
							key={id}
							type="button"
							onClick={() => setSection(id)}
							aria-current={section === id ? "page" : undefined}
							aria-label={label}
							title={label}
							className={cn(
								"relative flex h-8 items-center justify-center gap-2.5 rounded-md text-left text-[13px] lg:justify-start lg:px-2",
								section === id ? "bg-primary text-primary-foreground" : "hover:bg-foreground/6",
							)}
						>
							<span className={cn("flex size-5 shrink-0 items-center justify-center rounded-[5px] text-white shadow-xs", tile)}>
								<Icon className="size-3.5" strokeWidth={2.25} />
							</span>
							<span className="hidden min-w-0 flex-1 truncate lg:block">{label}</span>
							{id === "status" && notReady ? (
								<StateIcon state="fail" className={cn("absolute top-0.5 right-0.5 size-3 lg:static", section === id && "text-primary-foreground")} />
							) : dirty[id] ? (
								<span className={cn("absolute top-1 right-1 size-1.5 rounded-full lg:static", section === id ? "bg-primary-foreground" : "bg-primary")} aria-label="Unsaved changes" />
							) : counts[id] ? (
								<span className={cn("hidden text-xs tabular-nums lg:inline", section === id ? "text-primary-foreground/80" : "text-muted-foreground")}>{counts[id]}</span>
							) : null}
						</button>
					))}
				</nav>
				<div className="mt-auto hidden flex-col gap-2 p-2.5 lg:flex">{notices}</div>
			</aside>
			<main className="@container flex min-w-0 flex-1 flex-col">
				{(update || restart) && <div className="flex shrink-0 flex-col gap-2 border-b px-3 pt-9 pb-3 lg:hidden">{notices}</div>}
				{notReady && section !== "status" && (
					<div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b bg-destructive/10 px-8 py-2.5 text-[13px] text-destructive">
						<StateIcon state="fail" />
						<span className="min-w-0 flex-1">Earpiece isn't set up. {snapshot.summary}.</span>
						<Button size="xs" variant="outline" onClick={() => setSection("status")}>
							Open Status
						</Button>
					</div>
				)}
				{data?.error && section !== "status" && (
					<div className="flex shrink-0 items-start gap-2.5 border-b bg-destructive/10 px-8 py-2.5 text-[13px] text-destructive">
						<StateIcon state="fail" className="mt-px" />
						<span className="min-w-0 flex-1 break-words whitespace-pre-wrap">{data.error}</span>
					</div>
				)}
				<div className={cn("min-h-0 flex-1", section !== "status" && "hidden")}>
					<StatusPane />
				</div>
				{!data ? (
					section !== "status" && (
						<div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
							<Loader2 className="size-4 animate-spin" /> Loading config…
						</div>
					)
				) : (
					<>
						{/* Panes stay mounted so a draft survives switching sections. */}
						<div className={cn("min-h-0 flex-1", section !== "general" && "hidden")}>
							<GeneralPane {...paneProps("general", data)} />
						</div>
						<div className={cn("min-h-0 flex-1", section !== "commands" && "hidden")}>
							<CommandsPane {...paneProps("commands", data)} request={commandRequest} />
						</div>
						<div className={cn("min-h-0 flex-1", section !== "adapters" && "hidden")}>
							<AdaptersPane {...paneProps("adapters", data)} />
						</div>
						<div className={cn("min-h-0 flex-1", section !== "projects" && "hidden")}>
							<ProjectsPane
								{...paneProps("projects", data)}
								onOpenCommand={(request) => {
									// A fresh object each time, so asking for the same command twice still selects it.
									setCommandRequest({ ...request });
									setSection("commands");
								}}
							/>
						</div>
						<div className={cn("min-h-0 flex-1", section !== "instructions" && "hidden")}>
							<InstructionsPane {...paneProps("instructions", data)} />
						</div>
					</>
				)}
			</main>
		</div>
	);
}

function installed({ server, app }: UpdateInfo) {
	if (server && app && server !== app) return `This Mac has server ${server} and app ${app}.`;
	return `This Mac has ${server ?? app ?? "an older version"}.`;
}

// Update runs setup from npm in Terminal; setup replaces the server and this app, then reopens it.
function UpdateCard({ update, onLater }: { update: UpdateInfo; onLater: () => void }) {
	const [busy, setBusy] = useState(false);
	return (
		<div className="@container rounded-lg border border-primary/25 bg-primary/8 text-xs">
			<div className="flex flex-col gap-2 p-3 @md:flex-row @md:items-center @md:gap-4">
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<p className="flex items-start gap-1.5 font-medium">
						<ArrowDownToLine className="mt-px size-3.5 shrink-0 text-primary" />
						Earpiece {update.latest} is out.
					</p>
					<p className="text-muted-foreground">{installed(update)} Setup opens in Terminal and restarts this app.</p>
				</div>
				<div className="flex shrink-0 gap-1.5">
					<Button
						size="xs"
						disabled={busy}
						className="flex-1 @md:flex-none"
						onClick={async () => {
							setBusy(true);
							const result = await api.runAction({ id: "run-setup" });
							setBusy(false);
							(result.ok ? toast.success : toast.error)(result.message);
						}}
					>
						{busy ? <Loader2 className="animate-spin" /> : <ArrowDownToLine />}
						Update
					</Button>
					<Button size="xs" variant="ghost" onClick={onLater}>
						Later
					</Button>
				</div>
			</div>
		</div>
	);
}

function RestartCard({ onDone }: { onDone: () => void }) {
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	return (
		<div className="@container rounded-lg border border-warn/25 bg-warn-surface text-xs">
			<div className="flex flex-col gap-2 p-3 @md:flex-row @md:items-center @md:gap-4">
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<p className="flex items-start gap-1.5 font-medium">
						<StateIcon state="warn" className="mt-px size-3.5" />
						Restart Claude Desktop to load the saved config.
					</p>
					{confirming && <p className="text-muted-foreground">Open conversations reload.</p>}
				</div>
				<div className="flex shrink-0 gap-1.5">
					<Button
						size="xs"
						variant={confirming ? "destructive" : "outline"}
						disabled={busy}
						className="flex-1 @md:flex-none"
						onClick={async () => {
							if (!confirming) return setConfirming(true);
							setBusy(true);
							const result = await api.runAction({ id: "restart-claude" });
							setBusy(false);
							setConfirming(false);
							(result.ok ? toast.success : toast.error)(result.message);
							if (result.ok) onDone();
						}}
					>
						{busy ? <Loader2 className="animate-spin" /> : <RotateCw />}
						{confirming ? "Restart now" : "Restart…"}
					</Button>
					<Button size="xs" variant="ghost" onClick={() => (confirming ? setConfirming(false) : onDone())}>
						{confirming ? "Cancel" : "Later"}
					</Button>
				</div>
			</div>
		</div>
	);
}
