import { useEffect, useState } from "react";
import { CircleCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { LiveTask, Report as ReportData, ReportItem, SessionSummary } from "../../shared/types";
import { clock, duration, plural, sessionLabel } from "../../shared/format";
import { Button } from "@/components/ui/button";
import { OutcomeTag } from "@/components/status";
import { cn } from "@/lib/utils";
import { api, onShowReport } from "../rpc";

export default function Report({ initialId }: { initialId?: string }) {
	const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
	const [selected, setSelected] = useState<string | undefined>(initialId);
	const [report, setReport] = useState<ReportData | null | undefined>(undefined);
	const [showAll, setShowAll] = useState(false);

	useEffect(() => {
		void api.sessions({}).then((list) => {
			setSessions(list);
			setSelected((current) => current ?? list[0]?.session.id);
		});
		return onShowReport((id) => {
			setSelected(id);
			void api.sessions({}).then(setSessions);
		});
	}, []);

	useEffect(() => {
		if (!selected) return;
		setReport(undefined);
		setShowAll(false);
		void api.report({ id: selected }).then(setReport);
	}, [selected]);

	return (
		// Under 768px the session list is a scrolling strip above the report.
		<div className="flex h-screen flex-col md:flex-row">
			<aside className="flex shrink-0 flex-col gap-1 border-b bg-muted/50 px-2.5 pb-2.5 md:w-56 md:border-r md:border-b-0 md:pb-4 dark:bg-card/60">
				<div className="electrobun-webkit-app-region-drag -mx-2.5 h-10 shrink-0 md:h-12" />
				<p className="px-2 pb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">On-call sessions</p>
				{sessions?.length === 0 && <p className="px-2 text-xs text-muted-foreground">None yet. Press Go out in the menu bar before you leave.</p>}
				<div className="flex min-h-0 flex-1 gap-1 overflow-x-auto md:flex-col md:gap-0 md:overflow-x-visible md:overflow-y-auto">
					{sessions?.map(({ session, calls }) => (
						<button
							key={session.id}
							onClick={() => setSelected(session.id)}
							className={cn("shrink-0 rounded-lg px-2.5 py-2 text-left md:w-full", selected === session.id ? "bg-primary text-primary-foreground [&_span]:text-inherit" : "hover:bg-foreground/6")}
						>
							<span className="block text-[13px] font-medium whitespace-nowrap">{sessionLabel(session.start)}</span>
							<span className="block text-xs whitespace-nowrap text-muted-foreground">
								{session.end ? duration(session.start, session.end) : "on call now"} · {plural(calls, "call")}
							</span>
						</button>
					))}
				</div>
			</aside>
			<main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-5 pt-6 pb-8 sm:px-8 md:pt-10">
				{report === undefined && selected ? (
					<p className="flex items-center gap-2 text-sm text-muted-foreground">
						<Loader2 className="size-4 animate-spin" /> Reading the journal and checking tasks…
					</p>
				) : !report ? (
					<p className="text-sm text-muted-foreground">No away report yet.</p>
				) : (
					<ReportBody report={report} showAll={showAll} onShowAll={() => setShowAll(true)} />
				)}
			</main>
		</div>
	);
}

function summary(report: ReportData) {
	if (!report.calls) return "No calls from your phone.";
	const parts = [
		plural(report.calls, "call") + " from your phone",
		report.started.length && plural(report.started.length, "agent") + " started",
		report.approved.length && plural(report.approved.length, "approved action"),
		report.screen.length && `the screen read ${plural(report.screen.length, "time")}`,
		report.notRun.length && plural(report.notRun.length, "call") + " not run",
	].filter(Boolean);
	return parts.join(", ") + ".";
}

function ReportBody({ report, showAll, onShowAll }: { report: ReportData; showAll: boolean; onShowAll: () => void }) {
	const { session } = report;
	const sections = [
		{
			key: "waiting", title: "Waiting on you", tone: "warn" as const, count: report.waiting.length, empty: "nothing waiting on you",
			body: (
				<div className="flex flex-col gap-2">
					{report.waiting.map((task) => <TaskCard key={task.id} task={task} highlight />)}
				</div>
			),
		},
		{
			key: "started", title: "Started work", count: report.started.length, empty: "no agents started",
			body: (
				<div className="divide-y rounded-lg border">
					{report.started.map((task) => <TaskCard key={task.id} task={task} />)}
				</div>
			),
		},
		{ key: "approved", title: "Approved by voice", count: report.approved.length, empty: "nothing approved", body: <ItemList items={report.approved} /> },
		{ key: "screen", title: "Screen access", count: report.screen.length, empty: "the screen wasn't read", note: "Screenshots aren't stored. This is the whole record.", body: <ItemList items={report.screen} /> },
		{ key: "notRun", title: "Not run", tone: "fail" as const, count: report.notRun.length, empty: "every call ran", note: "A misheard request usually shows up here.", body: <ItemList items={report.notRun} /> },
	];
	const filled = sections.filter((section) => section.count > 0);
	const empty = sections.filter((section) => section.count === 0);
	return (
		<div className="flex max-w-5xl flex-col gap-6">
			<header className="flex flex-col gap-1.5">
				<h1 className="text-2xl font-semibold tracking-tight">While you were away</h1>
				<p className="text-sm text-muted-foreground">
					{sessionLabel(session.start)} to {session.end ? clock(session.end) : "now"} · {duration(session.start, session.end)}. {summary(report)}
				</p>
			</header>
			<div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
				<Stat label="calls" value={report.calls} />
				<Stat label="waiting on you" value={report.waiting.length} tone={report.waiting.length ? "warn" : undefined} />
				<Stat label="agents started" value={report.started.length} />
				<Stat label="screen reads" value={report.screen.length} tone={report.screen.length ? "screen" : undefined} />
				<Stat label="not run" value={report.notRun.length} tone={report.notRun.length ? "fail" : undefined} />
			</div>
			{filled.length > 0 && (
				<div className="columns-1 gap-6 lg:columns-2 [&>section]:mb-6 [&>section]:break-inside-avoid">
					{filled.map((section) => (
						<Section key={section.key} title={section.title} tone={section.tone} count={section.count} note={section.note}>
							{section.body}
						</Section>
					))}
				</div>
			)}
			{empty.length > 0 && (
				<p className="flex items-center gap-2 rounded-lg bg-muted/50 px-3.5 py-2.5 text-[13px] text-muted-foreground">
					<CircleCheck className="size-4 shrink-0 text-ok" />
					<span>
						{filled.length ? "Nothing else to report" : "Nothing to report"}: {empty.map((section) => section.empty).join(", ")}.
					</span>
				</p>
			)}
			{report.all.length > 0 && !showAll && (
				<button className="self-start text-[13px] font-medium text-primary hover:underline" onClick={onShowAll}>
					Show all {plural(report.all.length, "call")}
				</button>
			)}
			{showAll && (
				<Section title="All calls" count={report.all.length}>
					<ul className="divide-y rounded-lg border text-[13px]">
						{report.all.map((entry) => (
							<li key={entry.at + entry.tool} className="flex items-baseline gap-3 px-3.5 py-2">
								<span className="w-16 shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">{clock(entry.at)}</span>
								<span className="w-28 shrink-0 truncate font-mono text-xs sm:w-48">{entry.tool}</span>
								<span className="min-w-0 flex-1 truncate text-muted-foreground">{entry.result}</span>
								<OutcomeTag entry={entry} />
							</li>
						))}
					</ul>
				</Section>
			)}
		</div>
	);
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "warn" | "fail" | "screen" }) {
	return (
		<div className="flex flex-col gap-0.5 rounded-xl border bg-card px-3.5 py-2.5">
			<span className={cn("text-xl font-semibold tabular-nums", tone === "warn" && "text-warn", tone === "fail" && "text-destructive", tone === "screen" && "text-screen")}>{value}</span>
			<span className="text-xs text-muted-foreground">{label}</span>
		</div>
	);
}

function Section({ title, tone, count, note, children }: { title: string; tone?: "warn" | "fail"; count: number; note?: string; children: React.ReactNode }) {
	return (
		<section className="flex flex-col gap-2">
			<h2 className={cn("flex items-baseline gap-2 text-[13px] font-semibold", tone === "warn" && "text-warn", tone === "fail" && "text-destructive")}>
				{title}
				<span className="text-xs font-normal text-muted-foreground tabular-nums">{count}</span>
			</h2>
			{children}
			{note && <p className="text-xs text-muted-foreground">{note}</p>}
		</section>
	);
}

function ItemList({ items }: { items: ReportItem[] }) {
	if (!items.length) return null;
	return (
		<ul className="divide-y rounded-lg border text-[13px]">
			{items.map((item) => (
				<li key={item.at + item.title} className="flex gap-3 px-3.5 py-2.5">
					<span className="w-16 shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">{clock(item.at)}</span>
					<div className="flex min-w-0 flex-col gap-0.5">
						<span className="break-words">{item.title}</span>
						<span className="text-xs break-words text-muted-foreground">{item.detail}</span>
					</div>
				</li>
			))}
		</ul>
	);
}

function TaskCard({ task, highlight }: { task: LiveTask; highlight?: boolean }) {
	const [busy, setBusy] = useState(false);
	const orca = task.session.transport === "orca" || task.session.transport === "orca-chat";
	const label = orca ? "Open in Orca" : task.session.transport === "tmux" ? "Attach in Terminal" : "Open folder";
	return (
		<div className={cn("flex flex-col gap-1.5 px-3.5 py-3", highlight && "rounded-lg border border-warn/30 bg-warn-surface")}>
			<div className="flex items-baseline justify-between gap-2">
				<p className="truncate text-sm font-medium">{task.name}</p>
				<span className={cn("shrink-0 text-xs font-semibold", task.status === "waiting on you" ? "text-warn" : task.status === "working" || task.status === "running" ? "text-primary" : "text-muted-foreground")}>{task.status}</span>
			</div>
			<p className="text-xs text-muted-foreground">
				{task.agent} · {task.project.split("/").pop()} · started {clock(task.startedAt)}
			</p>
			{task.title && <p className="text-[13px] text-foreground/80">{task.title}</p>}
			<Button
				size="xs"
				variant="outline"
				className="mt-1 self-start"
				disabled={busy}
				onClick={async () => {
					setBusy(true);
					const result = await api.openTask({ id: task.id });
					setBusy(false);
					if (!result.ok) toast.error(result.message);
				}}
			>
				{label}
			</Button>
		</div>
	);
}
