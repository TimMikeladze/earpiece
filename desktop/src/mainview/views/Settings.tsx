import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, AudioLines, Blocks, FileWarning, FolderGit2, Loader2, Phone, RotateCw, ScrollText, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import type { HostRef, SaveResult, SectionId, SettingsData, UpdateInfo } from "../../shared/types";
import { Button } from "@/components/ui/button";
import { StateIcon } from "@/components/status";
import { cn } from "@/lib/utils";
import { api, useSnapshot } from "../rpc";
import { CommandsPane, type CommandRequest } from "./settings/Commands";
import { AdaptersPane, GeneralPane, InstructionsPane, ProjectsPane } from "./settings/panes";
import { StatusPane } from "./settings/Status";
import { ActionButton } from "./settings/ui";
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
// Panes that edit config.yaml, which can't be shown while the file doesn't parse.
const NEEDS_CONFIG: Section[] = ["commands", "projects", "instructions"];

// The app's one window. It opens on the section picked last (General at first); a banner names what blocks calls and offers the fix.
export default function Settings() {
	const [data, setData] = useState<SettingsData | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [section, setSectionState] = useState<Section>("general");
	const restored = useRef(false);
	const [dirty, setDirty] = useState<Partial<Record<Section, boolean>>>({});
	const snapshot = useSnapshot();
	// Dismissed cards, by version and by config change. A newer one shows again.
	const [laterUpdate, setLaterUpdate] = useState<string | null>(null);
	const [laterRestart, setLaterRestart] = useState<string | null>(null);
	const [commandRequest, setCommandRequest] = useState<CommandRequest | null>(null);
	const failing = snapshot?.checks.find((check) => check.state === "fail");
	const update = snapshot?.update && snapshot.update.latest !== laterUpdate ? snapshot.update : null;
	// Status has its own row with the same button.
	const restart = section !== "status" && snapshot?.restartFor && snapshot.restartFor.at !== laterRestart ? snapshot.restartFor : null;

	const loads = useRef(0);
	const reload = () => {
		const load = ++loads.current;
		return api.settings().then((next) => {
			// Two reloads can overlap; the last one asked for wins.
			if (load !== loads.current) return;
			setData(next);
			setLoadError(null);
			// Only the first load restores the section; later reloads follow a change.
			if (!restored.current) {
				restored.current = true;
				setSectionState(next.section);
			}
		}, (error) => load === loads.current && setLoadError(error instanceof Error ? error.message : String(error)));
	};
	function setSection(id: Section) {
		restored.current = true;
		setSectionState(id);
		void api.saveSettings({ section: id });
	}
	useEffect(() => void reload(), []);
	// An agent or an editor changed config.yaml, or setup registered Earpiece.
	const stamp = snapshot?.configStamp;
	const loadedStamp = useRef<string | undefined>(undefined);
	useEffect(() => {
		if (stamp === undefined) return;
		if (loadedStamp.current !== undefined && loadedStamp.current !== stamp) void reload();
		loadedStamp.current = stamp;
	}, [stamp]);

	const anyDirty = Object.values(dirty).some(Boolean);
	useEffect(() => api.setDirty(anyDirty), [anyDirty]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
			const picked = SECTIONS[Number(event.key) - 1];
			if (picked) {
				event.preventDefault();
				setSection(picked.id);
			}
			if (event.key === "f") {
				const search = [...document.querySelectorAll<HTMLInputElement>("[data-search]")].find((input) => input.offsetParent);
				if (search) {
					event.preventDefault();
					search.select();
				}
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	function saved(result: SaveResult) {
		if (!result.ok) return false;
		toast.success(result.message);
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
		onDirty: (value: boolean) => setDirty((current) => (Boolean(current[id]) === value ? current : { ...current, [id]: value })),
	});

	const notices = (
		<>
			{update && <UpdateCard update={update} onLater={() => setLaterUpdate(update.latest)} />}
			{restart && <RestartCard host={restart.host} onLater={() => setLaterRestart(restart.at)} />}
		</>
	);
	const unreadable = data && !data.readable && NEEDS_CONFIG.includes(section);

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
							{!snapshot ? <Loader2 className="size-3 animate-spin" /> : <StateIcon state={snapshot.ready ? "ok" : "fail"} className="size-3" />}
							{!snapshot ? "Checking…" : snapshot.ready ? "Ready for calls" : "Not ready"}
						</span>
					</div>
				</div>
				<nav aria-label="Sections" className="flex flex-col gap-0.5 px-2 lg:px-2.5">
					{SECTIONS.map(({ id, label, icon: Icon, tile }, index) => (
						<button
							key={id}
							type="button"
							onClick={() => setSection(id)}
							aria-current={section === id ? "page" : undefined}
							aria-label={label}
							title={`${label} (⌘${index + 1})`}
							className={cn(
								"relative flex h-8 items-center justify-center gap-2.5 rounded-md text-left text-[13px] lg:justify-start lg:px-2",
								section === id ? "bg-primary text-primary-foreground" : "hover:bg-foreground/6",
							)}
						>
							<span className={cn("flex size-5 shrink-0 items-center justify-center rounded-[5px] text-white shadow-xs", tile)}>
								<Icon className="size-3.5" strokeWidth={2.25} />
							</span>
							<span className="hidden min-w-0 flex-1 truncate lg:block">{label}</span>
							{id === "status" && failing ? (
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
				{section !== "status" && (failing || data?.error) && (
					<div role="alert" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b bg-destructive/10 px-5 py-2.5 text-[13px] @xl:px-8">
						<StateIcon state="fail" />
						<span className="min-w-0 flex-1 basis-60 break-words">
							{failing ? (
								<>
									<span className="font-medium">Calls won't get through.</span> {failing.problem ?? failing.label}
									{failing.id === "config" ? `: ${failing.detail}` : "."}
								</>
							) : data?.error}
						</span>
						{failing?.action && <ActionButton key={failing.action.id} size="xs" {...failing.action} />}
						<Button size="xs" variant="ghost" onClick={() => setSection("status")}>
							Open Status
						</Button>
					</div>
				)}
				<div className={cn("min-h-0 flex-1", section !== "status" && "hidden")}>
					<StatusPane />
				</div>
				{!data ? (
					section !== "status" && (
						<div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
							{loadError ? (
								<>
									<p>Couldn't load the settings: {loadError}</p>
									<Button size="sm" variant="outline" onClick={() => void reload()}>
										<RotateCw /> Try again
									</Button>
								</>
							) : (
								<span className="flex items-center gap-2">
									<Loader2 className="size-4 animate-spin" /> Loading config…
								</span>
							)}
						</div>
					)
				) : (
					<>
						{unreadable && (
							<div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
								<FileWarning className="size-8 text-muted-foreground/60" />
								<p className="text-sm font-medium">config.yaml can't be read</p>
								<p className="max-w-md font-mono text-xs break-words text-muted-foreground">{data.error}</p>
								<ActionButton id="open-config" label="Open config.yaml" quiet />
								<p className="text-xs text-muted-foreground">This window updates when the file is fixed.</p>
							</div>
						)}
						{/* Panes stay mounted so a draft survives switching sections. */}
						<div className={cn("min-h-0 flex-1", section !== "general" && "hidden")}>
							<GeneralPane {...paneProps("general", data)} snapshot={snapshot} />
						</div>
						<div className={cn("min-h-0 flex-1", (section !== "commands" || unreadable) && "hidden")}>
							<CommandsPane {...paneProps("commands", data)} host={snapshot?.host.name ?? "Claude Desktop"} request={commandRequest} />
						</div>
						<div className={cn("min-h-0 flex-1", section !== "adapters" && "hidden")}>
							<AdaptersPane {...paneProps("adapters", data)} />
						</div>
						<div className={cn("min-h-0 flex-1", (section !== "projects" || unreadable) && "hidden")}>
							<ProjectsPane
								{...paneProps("projects", data)}
								onOpenCommand={(request) => {
									// A fresh object each time, so asking for the same command twice still selects it.
									setCommandRequest({ ...request });
									setSection("commands");
								}}
							/>
						</div>
						<div className={cn("min-h-0 flex-1", (section !== "instructions" || unreadable) && "hidden")}>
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
	const [started, setStarted] = useState(false);
	return (
		<Card
			className="border-primary/25 bg-primary/8"
			icon={<ArrowDownToLine className="mt-px size-3.5 shrink-0 text-primary" />}
			title={started ? `Updating to ${update.latest} in Terminal` : `Earpiece ${update.latest} is out`}
			text={started ? "Answer its questions there. This app restarts at the end." : `${installed(update)} Setup opens in Terminal and restarts this app.`}
			// The button leaves once setup runs, so a second click can't start it twice.
			action={!started && <ActionButton id="run-setup" label="Update" icon={<ArrowDownToLine />} size="xs" variant="default" quiet onDone={() => setStarted(true)} />}
			onLater={onLater}
			later={started ? "Hide" : "Later"}
		/>
	);
}

// Shown while the desktop app runs with an older config.yaml, whoever changed it.
function RestartCard({ host, onLater }: { host: HostRef; onLater: () => void }) {
	return (
		<Card
			className="border-warn/25 bg-warn-surface"
			icon={<StateIcon state="warn" className="mt-px size-3.5" />}
			title={`Restart ${host.name} to use your changes`}
			action={<ActionButton key={host.id} id={host.restart} label="Restart…" icon={<RotateCw />} size="xs" confirm={host.restartNote} />}
			onLater={onLater}
			later="Later"
		/>
	);
}

function Card({ className, icon, title, text, action, onLater, later }: {
	className: string;
	icon: React.ReactNode;
	title: string;
	text?: string;
	action?: React.ReactNode;
	onLater: () => void;
	later: string;
}) {
	return (
		<div className={cn("@container rounded-lg border text-xs", className)}>
			<div className="flex flex-col gap-2 p-3 @md:flex-row @md:items-center @md:gap-4">
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<p className="flex items-start gap-1.5 font-medium">
						{icon}
						{title}
					</p>
					{text && <p className="text-muted-foreground">{text}</p>}
				</div>
				<div className="flex shrink-0 flex-wrap gap-1.5">
					{action}
					<Button size="xs" variant="ghost" onClick={onLater}>
						{later}
					</Button>
				</div>
			</div>
		</div>
	);
}
