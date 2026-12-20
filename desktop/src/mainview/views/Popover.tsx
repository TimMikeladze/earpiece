import { useState } from "react";
import { Loader2, Settings as SettingsIcon } from "lucide-react";
import { toast } from "sonner";
import type { Check, Snapshot } from "../../shared/types";
import { ago, clock } from "../../shared/format";
import { Button } from "@/components/ui/button";
import { OutcomeTag, StateIcon } from "@/components/status";
import { api, useSnapshot } from "../rpc";

export default function Popover() {
	const [snapshot, setSnapshot] = useSnapshot();
	return (
		<div className="h-screen p-1">
			<div className="flex h-full flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg">
				{!snapshot ? (
					<div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
						<Loader2 className="size-4 animate-spin" /> Checking…
					</div>
				) : snapshot.session ? (
					<OnCall snapshot={snapshot} onChange={setSnapshot} />
				) : (
					<BeforeYouLeave snapshot={snapshot} onChange={setSnapshot} />
				)}
			</div>
		</div>
	);
}

function Header({ title, subtitle, tone }: { title: string; subtitle: string; tone?: "warn" | "fail" }) {
	return (
		<div className="flex items-start justify-between gap-2 px-4 pt-3.5 pb-3">
			<div className="min-w-0">
				<h1 className="text-[15px] font-semibold">{title}</h1>
				<p className={tone === "fail" ? "text-xs text-destructive" : tone === "warn" ? "text-xs text-warn" : "text-xs text-muted-foreground"}>{subtitle}</p>
			</div>
			<Button variant="ghost" size="icon-sm" aria-label="Settings" onClick={() => void api.openView({ view: "settings" })}>
				<SettingsIcon />
			</Button>
		</div>
	);
}

function CheckRow({ check, onChange }: { check: Check; onChange: (snapshot: Snapshot) => void }) {
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	const action = check.action;
	async function run() {
		if (!action) return;
		if (action.confirm && !confirming) {
			setConfirming(true);
			return;
		}
		setBusy(true);
		const result = await api.runAction({ id: action.id });
		setBusy(false);
		setConfirming(false);
		(result.ok ? toast.success : toast.error)(result.message);
		onChange(await api.snapshot({ refresh: true }));
	}
	return (
		<li className="flex gap-2.5 px-3 py-2">
			<StateIcon state={check.state} className="mt-0.5" />
			<div className="min-w-0 flex-1">
				<p className="text-[13px] font-medium">{check.label}</p>
				<p className="text-xs leading-snug text-muted-foreground break-words">{check.detail}</p>
				{action && (
					<div className="mt-2 flex flex-wrap items-center gap-2">
						{confirming && <span className="text-xs text-warn">{action.confirm}</span>}
						<Button size="xs" variant={confirming ? "destructive" : "outline"} disabled={busy} onClick={() => void run()}>
							{busy && <Loader2 className="animate-spin" />}
							{confirming ? "Restart" : action.label}
						</Button>
						{confirming && (
							<Button size="xs" variant="ghost" onClick={() => setConfirming(false)}>
								Cancel
							</Button>
						)}
					</div>
				)}
			</div>
		</li>
	);
}

function TestLine({ snapshot }: { snapshot: Snapshot }) {
	if (!snapshot.testLine) return null;
	const heard = snapshot.testLine.heard;
	return (
		<div className="mx-2 mt-2 rounded-lg border bg-card px-3 py-2.5 text-xs">
			{heard ? (
				<p className="flex items-center gap-2 text-ok">
					<StateIcon state="ok" /> Heard from your phone {ago(heard.at)}: {heard.tool}.
				</p>
			) : (
				<div className="flex flex-col gap-1">
					<p className="flex items-center gap-2 font-medium">
						<Loader2 className="size-3.5 animate-spin" /> Waiting for your phone
					</p>
					<p className="text-muted-foreground">Ask in voice mode: “Which Earpiece adapters are available?”</p>
				</div>
			)}
		</div>
	);
}

function BeforeYouLeave({ snapshot, onChange }: { snapshot: Snapshot; onChange: (snapshot: Snapshot) => void }) {
	const failed = snapshot.checks.some((check) => check.state === "fail");
	const warned = snapshot.checks.some((check) => check.state === "warn");
	return (
		<>
			<Header title="Earpiece" subtitle={snapshot.summary} tone={failed ? "fail" : warned ? "warn" : undefined} />
			<div className="min-h-0 flex-1 overflow-y-auto">
				<ul className="mx-2 divide-y rounded-lg border bg-card">
					{snapshot.checks.map((check) => (
						<CheckRow key={check.id} check={check} onChange={onChange} />
					))}
				</ul>
				<TestLine snapshot={snapshot} />
			</div>
			<div className="flex gap-2 px-2 pt-3 pb-2">
				<Button className="h-9 flex-1" onClick={async () => onChange(await api.goOut({}))}>
					Go out
				</Button>
				<Button className="h-9 flex-1" variant="outline" onClick={async () => onChange(await api.startTestLine({}))}>
					Test the line
				</Button>
			</div>
			<div className="flex items-center justify-between border-t px-4 py-2.5 text-xs text-muted-foreground">
				<span>
					{snapshot.waiting} waiting on you · {snapshot.running} running
				</span>
				<div className="flex gap-3">
					<button className="font-medium text-primary hover:underline" onClick={() => void api.openView({ view: "report" })}>
						Last away report
					</button>
					<button className="hover:text-foreground" onClick={() => void api.quit({})}>
						Quit
					</button>
				</div>
			</div>
		</>
	);
}

function OnCall({ snapshot, onChange }: { snapshot: Snapshot; onChange: (snapshot: Snapshot) => void }) {
	const session = snapshot.session!;
	const problems = snapshot.checks.filter((check) => check.state === "fail");
	return (
		<>
			<Header title={`On call since ${clock(session.start)}`} subtitle="Keeping this Mac awake until you're back." />
			{problems.length > 0 && (
				<div className="mx-2 mb-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
					{problems.map((check) => `${check.label}: ${check.detail}`).join(" ")}
				</div>
			)}
			<div className="mx-2 min-h-0 flex-1 overflow-y-auto rounded-lg border bg-card">
				<p className="px-3 pt-2.5 pb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Live from your phone</p>
				{snapshot.live.length === 0 ? (
					<p className="px-3 pb-3 text-xs text-muted-foreground">No calls yet.</p>
				) : (
					<ul className="divide-y border-t">
						{snapshot.live.map((entry) => (
							<li key={entry.at + entry.tool} className="flex items-baseline gap-2.5 px-3 py-2 text-xs">
								<span className="w-14 shrink-0 text-muted-foreground tabular-nums">{clock(entry.at)}</span>
								<span className="min-w-0 flex-1 truncate">{entry.tool}</span>
								<OutcomeTag entry={entry} />
							</li>
						))}
					</ul>
				)}
			</div>
			<p className="px-4 pt-2.5 text-xs text-muted-foreground">Read-only here. Approvals happen by voice, so nobody at the desk can answer for you.</p>
			<div className="px-2 pt-3 pb-2">
				<Button variant="outline" className="h-9 w-full" onClick={async () => onChange(await api.comeBack({}))}>
					I'm back
				</Button>
			</div>
			<p className="px-4 pb-3 text-xs text-muted-foreground">Ends by itself when you use the keyboard or mouse after being away.</p>
		</>
	);
}
