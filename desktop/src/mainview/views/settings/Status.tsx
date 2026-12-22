import { useState } from "react";
import { ExternalLink, Loader2, Phone, Power, Radio } from "lucide-react";
import { toast } from "sonner";
import type { Check, Snapshot, TaskRow } from "../../../shared/types";
import { ago } from "../../../shared/format";
import { Button } from "@/components/ui/button";
import { StateIcon } from "@/components/status";
import { cn } from "@/lib/utils";
import { api, useSnapshot } from "../../rpc";
import { ActionButton } from "./ui";

const ORDER = { fail: 0, warn: 1, ok: 2 } as const;
const MAX_TASKS = 5;

// Whether a call from your phone would get through, and a test call to prove it.
export function StatusPane() {
	const snapshot = useSnapshot();
	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="electrobun-webkit-app-region-drag h-8 shrink-0" />
			<div className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-5 pb-6">
					{!snapshot ? (
						<div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
							<Loader2 className="size-4 animate-spin" /> Checking…
						</div>
					) : (
						<Checklist snapshot={snapshot} />
					)}
				</div>
			</div>
		</div>
	);
}

function Checklist({ snapshot }: { snapshot: Snapshot }) {
	const sorted = [...snapshot.checks].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
	const attention = sorted.filter((check) => check.state !== "ok");
	const passing = sorted.filter((check) => check.state === "ok");
	const tone = !snapshot.ready ? "fail" : attention.length ? "warn" : "ok";
	return (
		<>
			<header className="flex items-center gap-3 px-1 pt-3.5">
				<span
					className={cn(
						"flex size-10 shrink-0 items-center justify-center rounded-full",
						tone === "ok" && "bg-ok/15 text-ok",
						tone === "warn" && "bg-warn/15 text-warn",
						tone === "fail" && "bg-destructive/15 text-destructive",
					)}
				>
					<Phone className="size-5" />
				</span>
				<div className="min-w-0 flex-1">
					<h1 className="text-xl leading-tight font-semibold tracking-tight">{snapshot.ready ? "Ready for calls" : "Calls won't get through"}</h1>
					<p className={cn("text-[13px]", tone === "fail" ? "text-destructive" : tone === "warn" ? "text-warn" : "text-muted-foreground")}>{snapshot.summary}</p>
				</div>
			</header>
			{attention.length > 0 && (
				<ul className="divide-y overflow-hidden rounded-xl border bg-card">
					{attention.map((check) => (
						<ProblemRow key={check.id} check={check} />
					))}
				</ul>
			)}
			{snapshot.tasks.length > 0 && <Tasks tasks={snapshot.tasks} />}
			<PhoneTest snapshot={snapshot} />
			{passing.length > 0 && (
				<section className="flex flex-col gap-1.5">
					<h2 className="px-1 text-xs font-medium text-muted-foreground">
						{passing.length} of {snapshot.checks.length} checks pass
					</h2>
					<ul className="overflow-hidden rounded-xl border bg-card py-1">
						{passing.map((check) => (
							<PassingRow key={check.id} check={check} />
						))}
					</ul>
				</section>
			)}
			<footer className="flex items-center justify-between px-1 text-xs text-muted-foreground">
				<span>{snapshot.tasks.length === 0 && "No tasks running or waiting on you"}</span>
				<Button variant="ghost" size="xs" className="text-muted-foreground" onClick={api.quit}>
					<Power /> Quit Earpiece
				</Button>
			</footer>
		</>
	);
}

function ProblemRow({ check }: { check: Check }) {
	return (
		<li className={cn("flex gap-2.5 px-3.5 py-3", check.state === "fail" ? "bg-destructive/8" : "bg-warn-surface/60")}>
			<StateIcon state={check.state} className="mt-0.5" />
			<div className="flex min-w-0 flex-1 flex-col gap-2">
				<div>
					<p className="text-[13px] font-medium">{check.problem ?? check.label}</p>
					<p className="text-xs leading-snug break-words text-muted-foreground">{check.detail}</p>
				</div>
				{check.action && <ActionButton key={check.action.id} size="xs" {...check.action} />}
			</div>
		</li>
	);
}

// One line each; a click shows the whole detail.
function PassingRow({ check }: { check: Check }) {
	const [open, setOpen] = useState(false);
	return (
		<li>
			<button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-baseline gap-2.5 px-3.5 py-1.5 text-left hover:bg-muted/50" aria-expanded={open}>
				<StateIcon state="ok" className="size-3.5 self-start mt-0.5" />
				<span className="w-40 shrink-0 text-[13px]">{check.label}</span>
				<span className={cn("min-w-0 flex-1 text-xs text-muted-foreground", open ? "break-words" : "truncate")}>{check.detail}</span>
			</button>
		</li>
	);
}

function Tasks({ tasks }: { tasks: TaskRow[] }) {
	const waiting = tasks.filter((task) => task.waiting).length;
	const [opening, setOpening] = useState<string | null>(null);
	async function open(id: string) {
		setOpening(id);
		const result = await api.openTask(id);
		setOpening(null);
		if (!result.ok) toast.error(result.message);
	}
	return (
		<section className="flex flex-col gap-1.5">
			<h2 className="px-1 text-xs font-medium text-muted-foreground">
				{[waiting > 0 && `${waiting} waiting on you`, tasks.length > waiting && `${tasks.length - waiting} running`].filter(Boolean).join(" · ")}
			</h2>
			<ul className="divide-y overflow-hidden rounded-xl border bg-card">
				{tasks.slice(0, MAX_TASKS).map((task) => (
					<li key={task.id} className="flex items-center gap-2.5 px-3.5 py-2">
						<span className={cn("size-2 shrink-0 rounded-full", task.waiting ? "bg-warn" : "bg-ok")} aria-hidden />
						<span className="flex min-w-0 flex-1 flex-col">
							<span className="truncate text-[13px] font-medium">{task.name}</span>
							<span className="truncate text-xs text-muted-foreground">
								{task.waiting ? "Waiting on you" : "Running"} · {task.project} · {task.agent} · {ago(task.startedAt)}
							</span>
						</span>
						<Button size="xs" variant="outline" disabled={opening === task.id} aria-label={`Open ${task.name}`} onClick={() => void open(task.id)}>
							{opening === task.id ? <Loader2 className="animate-spin" /> : <ExternalLink />} Open
						</Button>
					</li>
				))}
				{tasks.length > MAX_TASKS && <li className="px-3.5 py-2 text-xs text-muted-foreground">And {tasks.length - MAX_TASKS} more. Ask “what's running?” to hear them.</li>}
			</ul>
		</section>
	);
}

const PHRASE = "“Which Earpiece adapters are available?”";

function PhoneTest({ snapshot }: { snapshot: Snapshot }) {
	const [busy, setBusy] = useState(false);
	const test = snapshot.testLine;
	const waiting = test && !test.heard && !test.expired;
	const blocked = !snapshot.ready ? "Fix the problem above first." : !snapshot.testable ? "Needs activity logging, which this setup doesn't have." : null;
	async function start() {
		setBusy(true);
		await api.startTestLine();
		setBusy(false);
	}
	return (
		<section aria-live="polite" className={cn("flex items-center gap-3 rounded-xl border px-3.5 py-3", test?.heard ? "border-ok/30 bg-ok/10" : test?.expired ? "border-warn/25 bg-warn-surface" : "bg-card")}>
			<div className="flex min-w-0 flex-1 gap-2.5">
				{test?.heard ? <StateIcon state="ok" className="mt-0.5" />
					: test?.expired ? <StateIcon state="warn" className="mt-0.5" />
					: waiting ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />
					: <Radio className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
				<div className="min-w-0">
					<p className="text-[13px] font-medium">
						{test?.heard ? "It works" : test?.expired ? "No call came in" : waiting ? "Waiting for your phone…" : "Test from your phone"}
					</p>
					<p className="text-xs leading-snug text-muted-foreground">
						{test?.heard ? `Your phone reached this Mac ${ago(test.heard.at)} (${test.heard.tool}).`
							: test?.expired ? "Open the conversation that's connected to this Mac on your phone, then try again."
							: waiting ? snapshot.host.id === "claude"
								? <>Open Claude on your phone, start voice mode and ask {PHRASE}</>
								: <>On your phone, open the {snapshot.host.name} conversation connected to this Mac and ask {PHRASE}</>
							: blocked ?? "Ask one question in voice mode to check the whole path."}
					</p>
				</div>
			</div>
			{waiting ? (
				<Button size="sm" variant="ghost" onClick={() => void api.stopTestLine()}>
					Cancel
				</Button>
			) : (
				<Button size="sm" variant="outline" disabled={busy || blocked !== null} onClick={() => void start()}>
					{busy && <Loader2 className="animate-spin" />} {test ? "Test again" : "Start test"}
				</Button>
			)}
		</section>
	);
}
