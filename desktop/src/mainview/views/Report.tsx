import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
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
		<div className="flex h-screen">
			<aside className="flex w-56 shrink-0 flex-col gap-1 border-r bg-muted/40 px-2.5 pt-12 pb-4">
				<p className="px-2 pb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">On-call sessions</p>
				{sessions?.length === 0 && <p className="px-2 text-xs text-muted-foreground">None yet. Press Go out in the menu bar before you leave.</p>}
				<div className="min-h-0 flex-1 overflow-y-auto">
					{sessions?.map(({ session, calls }) => (
						<button
							key={session.id}
							onClick={() => setSelected(session.id)}
							className={cn("w-full rounded-lg px-2.5 py-2 text-left", selected === session.id ? "bg-primary/12" : "hover:bg-muted")}
						>
							<span className="block text-[13px] font-medium">{sessionLabel(session.start)}</span>
							<span className="block text-xs text-muted-foreground">
								{session.end ? duration(session.start, session.end) : "on call now"} · {plural(calls, "call")}
							</span>
						</button>
					))}
				</div>
			</aside>
			<main className="min-w-0 flex-1 overflow-y-auto px-8 pt-10 pb-8">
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
	return (
		<div className="flex max-w-5xl flex-col gap-6">
			<header className="flex flex-col gap-1.5">
				<h1 className="text-2xl font-semibold">While you were away</h1>
				<p className="text-sm text-muted-foreground">
					{clock(session.start)} to {session.end ? clock(session.end) : "now"}. {summary(report)}
				</p>
			</header>
			<div className="grid gap-6 lg:grid-cols-2">
				<div className="flex flex-col gap-6">
					<Section title="Waiting on you" tone="warn" count={report.waiting.length} empty="Nothing is waiting on you.">
						{report.waiting.length > 0 && (
							<div className="flex flex-col gap-2">
								{report.waiting.map((task) => (
									<TaskCard key={task.id} task={task} highlight />
								))}
							</div>
						)}
					</Section>
					<Section title="Started work" count={report.started.length} empty="No agents started during this session.">
						{report.started.length > 0 && (
							<div className="divide-y rounded-lg border">
								{report.started.map((task) => (
									<TaskCard key={task.id} task={task} />
								))}
							</div>
						)}
					</Section>
					<Section title="Approved by voice" count={report.approved.length} empty="No approved actions.">
						<ItemList items={report.approved} />
					</Section>
				</div>
				<div className="flex flex-col gap-6">
					<Section title="Screen access" count={report.screen.length} empty="The screen wasn't read." note={report.screen.length ? "Screenshots aren't stored. This is the whole record." : undefined}>
						<ItemList items={report.screen} />
					</Section>
					<Section title="Not run" tone="fail" count={report.notRun.length} empty="Every call ran." note={report.notRun.length ? "A misheard request usually shows up here." : undefined}>
						<ItemList items={report.notRun} />
					</Section>
					{report.all.length > 0 && !showAll && (
						<button className="self-start text-[13px] font-medium text-primary hover:underline" onClick={onShowAll}>
							All {plural(report.all.length, "call")}
						</button>
					)}
				</div>
			</div>
			{showAll && (
				<Section title="All calls" count={report.all.length} empty="">
					<ul className="divide-y rounded-lg border text-[13px]">
						{report.all.map((entry) => (
							<li key={entry.at + entry.tool} className="flex items-baseline gap-3 px-3.5 py-2">
								<span className="w-16 shrink-0 whitespace-nowrap text-muted-foreground tabular-nums">{clock(entry.at)}</span>
								<span className="w-48 shrink-0 truncate font-mono text-xs">{entry.tool}</span>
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

function Section({ title, tone, count, empty, note, children }: { title: string; tone?: "warn" | "fail"; count: number; empty: string; note?: string; children: React.ReactNode }) {
	const hasContent = count > 0;
	return (
		<section className="flex flex-col gap-2">
			<h2 className={cn("text-[13px] font-semibold", tone === "warn" && "text-warn", tone === "fail" && "text-destructive")}>{title}</h2>
			{hasContent ? children : <p className="text-[13px] text-muted-foreground">{empty}</p>}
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
