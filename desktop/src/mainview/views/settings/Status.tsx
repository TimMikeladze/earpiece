import { useState } from "react";
import { Loader2, Phone, Power, Radio } from "lucide-react";
import { toast } from "sonner";
import type { Check, Snapshot } from "../../../shared/types";
import { ago } from "../../../shared/format";
import { Button } from "@/components/ui/button";
import { StateIcon } from "@/components/status";
import { cn } from "@/lib/utils";
import { api, useSnapshot } from "../../rpc";

const ORDER = { fail: 0, warn: 1, ok: 2 } as const;

// Whether a call from your phone would get through, and a test call to prove it.
export function StatusPane() {
	const [snapshot, setSnapshot] = useSnapshot();
	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="electrobun-webkit-app-region-drag h-8 shrink-0" />
			{/* One scrolling column, so the buttons follow the checklist instead of the window's bottom edge. */}
			<div className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto flex w-full max-w-xl flex-col px-4 pb-6">
					{!snapshot ? (
						<div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
							<Loader2 className="size-4 animate-spin" /> Checking…
						</div>
					) : (
						<Checklist snapshot={snapshot} onChange={setSnapshot} />
					)}
				</div>
			</div>
		</div>
	);
}

function Header({ title, subtitle, tone, icon }: { title: string; subtitle: string; tone: "ok" | "warn" | "fail"; icon: React.ReactNode }) {
	return (
		<div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
			<span
				className={cn(
					"flex size-9 shrink-0 items-center justify-center rounded-full [&_svg]:size-4.5",
					tone === "ok" && "bg-ok/15 text-ok",
					tone === "warn" && "bg-warn/15 text-warn",
					tone === "fail" && "bg-destructive/15 text-destructive",
				)}
			>
				{icon}
			</span>
			<div className="min-w-0 flex-1">
				<h1 className="text-[15px] leading-tight font-semibold">{title}</h1>
				<p className={cn("truncate text-xs", tone === "fail" ? "text-destructive" : tone === "warn" ? "text-warn" : "text-muted-foreground")}>{subtitle}</p>
			</div>
		</div>
	);
}

function CheckRow({ check, onChange }: { check: Check; onChange: (snapshot: Snapshot) => void }) {
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	const [open, setOpen] = useState(false);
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

	// Passing checks take one line; a click shows the detail.
	if (check.state === "ok" && !action) {
		return (
			<li>
				<button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-2.5 px-3 py-1.5 text-left hover:bg-muted/50" aria-expanded={open}>
					<StateIcon state="ok" className="mt-0.5 size-3.5" />
					<span className="flex min-w-0 flex-1 flex-col">
						<span className="text-[13px]">{check.label}</span>
						<span className={cn("text-xs text-muted-foreground", open ? "break-words" : "truncate")}>{check.detail}</span>
					</span>
				</button>
			</li>
		);
	}

	return (
		<li className={cn("flex gap-2.5 px-3 py-2.5", check.state === "fail" && "bg-destructive/8", check.state === "warn" && "bg-warn-surface/60")}>
			<StateIcon state={check.state} className="mt-0.5" />
			<div className="min-w-0 flex-1">
				<p className="text-[13px] font-medium">{check.label}</p>
				<p className="text-xs leading-snug break-words text-muted-foreground">{check.detail}</p>
				{action && (
					<div className="mt-2 flex flex-wrap items-center gap-2">
						{confirming && <span className="w-full text-xs text-warn">{action.confirm}</span>}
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
		<div className={cn("mx-2 mt-2 rounded-lg border px-3 py-2.5 text-xs", heard ? "border-ok/30 bg-ok/10" : "bg-card")}>
			{heard ? (
				<p className="flex items-center gap-2 font-medium text-ok">
					<StateIcon state="ok" /> It works. Your phone reached this Mac {ago(heard.at)} ({heard.tool}).
				</p>
			) : (
				<div className="flex flex-col gap-1">
					<p className="flex items-center gap-2 font-medium">
						<Loader2 className="size-3.5 animate-spin text-primary" /> Waiting for your phone…
					</p>
					<p className="text-muted-foreground">On your phone, open Claude in voice mode and ask: “Which Earpiece adapters are available?”</p>
				</div>
			)}
		</div>
	);
}

function Footer({ snapshot }: { snapshot: Snapshot }) {
	return (
		<div className="flex items-center gap-1 border-t px-2 py-1.5 text-xs text-muted-foreground">
			<span className="min-w-0 flex-1 truncate px-2">
				{snapshot.waiting > 0 ? <span className="font-medium text-warn">{snapshot.waiting} waiting on you</span> : "Nothing waiting"} · {snapshot.running} running
			</span>
			<Button variant="ghost" size="xs" className="text-muted-foreground" onClick={() => void api.quit({})}>
				<Power /> Quit
			</Button>
		</div>
	);
}

function Checklist({ snapshot, onChange }: { snapshot: Snapshot; onChange: (snapshot: Snapshot) => void }) {
	const failed = snapshot.checks.some((check) => check.state === "fail");
	const warned = snapshot.checks.some((check) => check.state === "warn");
	const sorted = [...snapshot.checks].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
	const attention = sorted.filter((check) => check.state !== "ok" || check.action);
	const passing = sorted.filter((check) => check.state === "ok" && !check.action);
	const [busy, setBusy] = useState(false);
	return (
		<>
			<Header
				title={failed ? "Not ready" : "Ready for calls"}
				subtitle={snapshot.summary}
				tone={failed ? "fail" : warned ? "warn" : "ok"}
				icon={<Phone />}
			/>
			<div className="min-h-0 flex-1 overflow-y-auto">
				{attention.length > 0 && (
					<ul className="mx-2 mb-2 divide-y overflow-hidden rounded-lg border bg-card">
						{attention.map((check) => (
							<CheckRow key={check.id} check={check} onChange={onChange} />
						))}
					</ul>
				)}
				{passing.length > 0 && (
					<>
						<p className="px-4 pt-1 pb-1.5 text-[11px] font-medium text-muted-foreground">
							{passing.length} of {snapshot.checks.length} checks pass
						</p>
						<ul className="mx-2 overflow-hidden rounded-lg border bg-card py-1">
							{passing.map((check) => (
								<CheckRow key={check.id} check={check} onChange={onChange} />
							))}
						</ul>
					</>
				)}
				<TestLine snapshot={snapshot} />
			</div>
			<div className="flex flex-col gap-2 px-2 pt-3 pb-2">
				<Button
					className="h-9 w-full"
					variant="outline"
					disabled={busy}
					onClick={async () => {
						setBusy(true);
						onChange(await api.startTestLine({}));
						setBusy(false);
					}}
				>
					{busy ? <Loader2 className="animate-spin" /> : <Radio />} Test from your phone
				</Button>
			</div>
			<Footer snapshot={snapshot} />
		</>
	);
}
