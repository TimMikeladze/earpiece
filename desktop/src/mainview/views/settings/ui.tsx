import { useEffect, useRef, useState } from "react";
import { ChevronRight, Loader2, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { CheckActionId } from "../../../shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "../../rpc";
import { StateIcon } from "@/components/status";
import { cn } from "@/lib/utils";

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// A draft of `source` that survives reloads. A reload replaces the draft when it had no
// edits, or when it still is what this pane just saved. Anything typed during a save stays.
// `merge` brings a change made elsewhere into a draft that has edits of its own.
export function useDraft<T>(source: T, merge?: (draft: T, before: T, after: T) => T) {
	const [draft, setDraft] = useState(source);
	const base = useRef(source);
	const saved = useRef<{ value: T } | null>(null);
	useEffect(() => {
		const before = base.current;
		const sent = saved.current;
		base.current = source;
		saved.current = null;
		setDraft((current) => {
			if (same(current, before) || (sent && same(current, sent.value))) return source;
			return merge && !sent ? merge(current, before, source) : current;
		});
	}, [source]);
	return {
		draft,
		setDraft,
		dirty: !same(draft, source),
		revert: () => setDraft(source),
		markSaved: (value: T) => (saved.current = { value }),
	};
}

// Cmd+<key>. Runs after React has applied what the focused field commits on the same key.
export function useShortcut(enabled: boolean, key: string, run: () => void) {
	const latest = useRef(run);
	latest.current = run;
	useEffect(() => {
		if (!enabled) return;
		const onKey = (event: KeyboardEvent) => {
			if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== key) return;
			event.preventDefault();
			setTimeout(() => latest.current(), 0);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [enabled, key]);
}

// `centered` lines the title up with a pane whose content is a centered column.
export function PaneHeader({ title, description, actions, centered }: { title: string; description: React.ReactNode; actions?: React.ReactNode; centered?: boolean }) {
	return (
		<header className="electrobun-webkit-app-region-drag shrink-0 pt-7 pb-5">
			<div className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-5 @xl:px-8", centered && "mx-auto max-w-3xl")}>
			<div className="flex min-w-0 flex-col gap-1">
				<h1 className="text-xl font-semibold tracking-tight">{title}</h1>
				<p className="max-w-2xl text-[13px] text-muted-foreground">{description}</p>
			</div>
			{actions && <div className="electrobun-webkit-app-region-no-drag flex shrink-0 items-center gap-2">{actions}</div>}
			</div>
		</header>
	);
}

export function Group({ title, description, children, className }: { title?: string; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
	return (
		<section className={cn("flex flex-col gap-2", className)}>
			{(title || description) && (
				<div className="flex flex-col gap-0.5 px-1">
					{title && <h2 className="text-[13px] font-semibold">{title}</h2>}
					{description && <p className="text-xs text-muted-foreground">{description}</p>}
				</div>
			)}
			{/* A container, so rows stack by the group's own width rather than the window's. */}
			<div className="@container flex flex-col divide-y rounded-xl border bg-card">{children}</div>
		</section>
	);
}

// One row of a group: label and hint on the left, the control on the right.
// `stacked` puts the control under the label, for wide inputs. In a group
// narrower than 32rem every row stacks.
export function Row({ label, hint, htmlFor, children, stacked, className }: {
	label: React.ReactNode;
	hint?: React.ReactNode;
	htmlFor?: string;
	children?: React.ReactNode;
	stacked?: boolean;
	className?: string;
}) {
	const text = (
		<div className="flex min-w-0 flex-col gap-0.5">
			{htmlFor ? (
				<label htmlFor={htmlFor} className="text-[13px] font-medium">
					{label}
				</label>
			) : (
				<span className="text-[13px] font-medium">{label}</span>
			)}
			{hint && <p className="text-xs leading-snug text-muted-foreground">{hint}</p>}
		</div>
	);
	if (stacked) {
		return (
			<div className={cn("flex flex-col gap-2.5 px-4 py-3", className)}>
				{text}
				{children}
			</div>
		);
	}
	return (
		<div className={cn("flex flex-col gap-2.5 px-4 py-3 @lg:min-h-12 @lg:flex-row @lg:items-center @lg:justify-between @lg:gap-6 @lg:py-2.5", className)}>
			{text}
			{children !== undefined && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2 @lg:shrink-0 @lg:flex-nowrap">{children}</div>}
		</div>
	);
}

export function Segmented<T extends string>({ value, options, onChange, label, className }: {
	value: T;
	options: { value: T; label: React.ReactNode }[];
	onChange: (value: T) => void;
	label: string;
	className?: string;
}) {
	const move = (event: React.KeyboardEvent<HTMLDivElement>) => {
		const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
		if (!step) return;
		event.preventDefault();
		const index = (options.findIndex((option) => option.value === value) + step + options.length) % options.length;
		(event.currentTarget.children[index] as HTMLElement).focus();
		onChange(options[index].value);
	};
	return (
		<div role="radiogroup" aria-label={label} onKeyDown={move} className={cn("inline-flex max-w-full rounded-lg bg-muted p-0.5", className)}>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					role="radio"
					aria-checked={value === option.value}
					tabIndex={value === option.value ? 0 : -1}
					onClick={() => onChange(option.value)}
					className={cn(
						"inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[13px] whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-3.5",
						value === option.value ? "bg-background font-medium text-foreground shadow-sm dark:bg-input/60" : "text-muted-foreground hover:text-foreground",
					)}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}

export function Callout({ tone, children, className }: { tone: "warn" | "fail" | "info"; children: React.ReactNode; className?: string }) {
	return (
		<div
			className={cn(
				"flex gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] leading-snug",
				tone === "warn" && "border-warn/25 bg-warn-surface",
				tone === "fail" && "border-destructive/30 bg-destructive/10 text-destructive",
				tone === "info" && "bg-muted/60 text-muted-foreground",
				className,
			)}
		>
			{tone !== "info" && <StateIcon state={tone} className="mt-px" />}
			<div className="min-w-0 flex-1 break-words whitespace-pre-wrap">{children}</div>
		</div>
	);
}

// Bottom bar for panes that write config.yaml. Save runs `earpiece check` first.
// An error shows right above it, in view wherever the pane is scrolled.
export function SaveBar({ dirty, busy, error, onRevert, onSave, left }: {
	dirty: boolean;
	busy: boolean;
	error?: string | null;
	onRevert: () => void;
	onSave: () => void;
	left?: React.ReactNode;
}) {
	return (
		<div className="@container shrink-0 border-t bg-background/95">
			{error && (
				<div role="alert" className="max-h-40 overflow-y-auto px-3 pt-3 @md:px-6">
					<Callout tone="fail">{error}</Callout>
				</div>
			)}
			<div className="flex items-center gap-2 px-3 py-3 @md:px-6">
				{left}
				{/* Under 28rem the status text hides; the span stays as the spacer. */}
				<span className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted-foreground @max-md:*:hidden">
					{busy ? (
						<span className="truncate">Checking with earpiece check…</span>
					) : dirty ? (
						<>
							<span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
							<span className="font-medium whitespace-nowrap text-foreground">Unsaved changes</span>
						</>
					) : (
						<span className="truncate">No changes</span>
					)}
				</span>
				<Button variant="ghost" onClick={onRevert} disabled={!dirty || busy}>
					Revert
				</Button>
				<Button onClick={onSave} disabled={!dirty || busy} className="min-w-20">
					{busy && <Loader2 className="animate-spin" />}
					Save
					<kbd className="ml-1 hidden font-sans text-[11px] opacity-60 @sm:inline">⌘S</kbd>
				</Button>
			</div>
		</div>
	);
}

// Asks once more in place, with a way out.
export function DeleteButton({ label, confirmLabel, busy, onDelete }: { label: string; confirmLabel: string; busy?: boolean; onDelete: () => void }) {
	const [confirming, setConfirming] = useState(false);
	if (!confirming) {
		return (
			<Button variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>
				{busy ? <Loader2 className="animate-spin" /> : <Trash2 />} {label}
			</Button>
		);
	}
	return (
		<>
			<Button
				variant="destructive"
				className="min-w-0 shrink"
				onClick={() => {
					setConfirming(false);
					onDelete();
				}}
			>
				<Trash2 /> <span className="truncate">{confirmLabel}</span>
			</Button>
			<Button variant="ghost" onClick={() => setConfirming(false)}>
				Cancel
			</Button>
		</>
	);
}

// Runs one of the main process's actions and reports the result. With `confirm`, the
// first click shows that text and the second one acts.
export function ActionButton({ id, label, icon, confirm, confirmLabel = "Restart now", size = "sm", variant = "outline", quiet, onDone }: {
	id: CheckActionId;
	label: string;
	icon?: React.ReactNode;
	confirm?: string;
	confirmLabel?: string;
	size?: "xs" | "sm";
	variant?: "outline" | "default";
	// Only failures get a toast.
	quiet?: boolean;
	onDone?: () => void;
}) {
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	async function run() {
		if (confirm && !confirming) return setConfirming(true);
		setBusy(true);
		const result = await api.runAction(id);
		setBusy(false);
		setConfirming(false);
		if (!result.ok) toast.error(result.message, { duration: 10_000 });
		else {
			if (!quiet) toast.success(result.message);
			onDone?.();
		}
	}
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			{confirming && <span className="mr-1 text-xs text-warn">{confirm}</span>}
			<Button size={size} variant={confirming ? "destructive" : variant} disabled={busy} onClick={() => void run()}>
				{busy ? <Loader2 className="animate-spin" /> : icon}
				{confirming ? confirmLabel : label}
			</Button>
			{confirming && !busy && (
				<Button size={size} variant="ghost" onClick={() => setConfirming(false)}>
					Cancel
				</Button>
			)}
		</div>
	);
}

// An input that hands over its text on Return, on blur and on Cmd+S. `onPending` says
// whether it holds text that hasn't been handed over, which counts as an unsaved change.
export function CommitInput({ value, onChange, onCommit, onPending, onKeyDown, ...props }: Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
	value: string;
	onChange: (value: string) => void;
	onCommit: () => void;
	onPending?: (pending: boolean) => void;
}) {
	const pending = value.trim() !== "";
	useEffect(() => {
		onPending?.(pending);
		return () => onPending?.(false);
	}, [pending]);
	return (
		<Input
			{...props}
			value={value}
			onChange={(e) => onChange(e.target.value)}
			onBlur={onCommit}
			onKeyDown={(e) => {
				if (e.key === "Enter" && !e.nativeEvent.isComposing) {
					e.preventDefault();
					onCommit();
				} else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") onCommit();
				else onKeyDown?.(e);
			}}
		/>
	);
}

// A list of phrases. Click one to edit it; Backspace in the empty input does the same to the last.
export function ChipInput({ values, onChange, onPending, label, placeholder }: {
	values: string[];
	onChange: (values: string[]) => void;
	onPending: (pending: boolean) => void;
	label: string;
	placeholder: string;
}) {
	const [text, setText] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const withText = () => {
		const value = text.trim();
		return value && !values.includes(value) ? [...values, value] : values;
	};
	function edit(index: number) {
		onChange(withText().filter((_, i) => i !== index));
		setText(values[index]);
		input.current?.focus();
	}
	return (
		<div className="flex flex-wrap items-center gap-1.5">
			{values.map((value, index) => (
				<span key={`${index}:${value}`} className="inline-flex min-h-7 max-w-full items-center gap-0.5 rounded-full bg-muted pr-1 text-[13px]">
					<button type="button" title="Edit" className="min-w-0 truncate rounded-full py-1 pl-3 hover:text-primary" onClick={() => edit(index)}>
						{value}
					</button>
					<Button variant="ghost" size="icon-xs" className="rounded-full" aria-label={`Remove ${value}`} onClick={() => onChange(values.filter((_, i) => i !== index))}>
						<X />
					</Button>
				</span>
			))}
			<CommitInput
				ref={input}
				aria-label={label}
				className="h-7 w-60 max-w-full rounded-full px-3 text-[13px]"
				placeholder={placeholder}
				value={text}
				onChange={setText}
				onPending={onPending}
				onCommit={() => {
					if (withText() !== values) onChange(withText());
					setText("");
				}}
				onKeyDown={(e) => {
					if (e.key !== "Backspace" || text || !values.length) return;
					e.preventDefault();
					edit(values.length - 1);
				}}
			/>
		</div>
	);
}

export function Disclosure({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<section className="flex flex-col gap-2">
			<button type="button" onClick={() => setOpen((v) => !v)} className="flex max-w-full flex-wrap items-baseline gap-x-1 self-start rounded px-1 text-left text-[13px] font-semibold" aria-expanded={open}>
				<ChevronRight className={cn("size-3.5 self-center transition-transform", open && "rotate-90")} />
				{title}
				<span className="ml-1 text-xs font-normal text-muted-foreground">{hint}</span>
			</button>
			{open && children}
		</section>
	);
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
	return (
		<div className="relative">
			<Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
			<input
				type="search"
				data-search
				aria-label={placeholder}
				placeholder={placeholder}
				value={value}
				onChange={(e) => onChange(e.target.value)}
				className="h-7 w-full rounded-md border border-input bg-background pr-2 pl-8 text-[13px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
			/>
		</div>
	);
}

// A row in a master list: title, subtitle, optional leading icon and an unsaved dot.
export function ListItem({ selected, onClick, icon, title, subtitle, dirty, mono }: {
	selected: boolean;
	onClick: () => void;
	icon?: React.ReactNode;
	title: React.ReactNode;
	subtitle?: React.ReactNode;
	dirty?: boolean;
	mono?: boolean;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-current={selected || undefined}
			className={cn("flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left", selected ? "bg-primary/15" : "hover:bg-muted")}
		>
			{icon && <span className={cn("mt-0.5 shrink-0 [&_svg]:size-4", selected ? "text-primary" : "text-muted-foreground")}>{icon}</span>}
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="flex items-center gap-1.5">
					<span className={cn("truncate text-[13px] font-medium", mono && "font-mono text-[12.5px]")}>{title}</span>
					{dirty && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label="Unsaved changes" />}
				</span>
				{subtitle && <span className="truncate text-xs text-muted-foreground">{subtitle}</span>}
			</span>
		</button>
	);
}

export function Chip({ children, tone = "muted", className }: { children: React.ReactNode; tone?: "muted" | "ok" | "warn" | "plain"; className?: string }) {
	return (
		<span
			className={cn(
				"inline-flex h-6 items-center gap-1 rounded-md px-2 font-mono text-[11.5px] whitespace-nowrap",
				tone === "muted" && "bg-muted text-foreground/80",
				tone === "ok" && "bg-ok/12 text-ok",
				tone === "warn" && "bg-warn/14 text-warn",
				tone === "plain" && "border text-foreground/80",
				className,
			)}
		>
			{children}
		</span>
	);
}
