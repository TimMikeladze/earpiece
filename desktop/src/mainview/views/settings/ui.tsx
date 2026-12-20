import { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StateIcon } from "@/components/status";
import { cn } from "@/lib/utils";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// A draft of `source` that survives reloads. A reload replaces the draft only when
// it had no edits, or right after this pane saved it.
export function useDraft<T>(source: T) {
	const [draft, setDraft] = useState(source);
	const base = useRef(source);
	const adoptNext = useRef(false);
	useEffect(() => {
		const old = base.current;
		base.current = source;
		const adopt = adoptNext.current;
		adoptNext.current = false;
		setDraft((current) => (adopt || same(current, old) ? source : current));
	}, [source]);
	return {
		draft,
		setDraft,
		dirty: !same(draft, source),
		revert: () => setDraft(source),
		adoptNextLoad: () => (adoptNext.current = true),
	};
}

export function useSaveShortcut(enabled: boolean, save: () => void) {
	const latest = useRef(save);
	latest.current = save;
	useEffect(() => {
		if (!enabled) return;
		const onKey = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
				event.preventDefault();
				latest.current();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [enabled]);
}

export function PaneHeader({ title, description, actions }: { title: string; description: React.ReactNode; actions?: React.ReactNode }) {
	return (
		<header className="electrobun-webkit-app-region-drag flex shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-3 px-5 pt-7 pb-5 @xl:px-8">
			<div className="flex min-w-0 flex-col gap-1">
				<h1 className="text-xl font-semibold tracking-tight">{title}</h1>
				<p className="max-w-2xl text-[13px] text-muted-foreground">{description}</p>
			</div>
			{actions && <div className="electrobun-webkit-app-region-no-drag flex shrink-0 items-center gap-2">{actions}</div>}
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
	return (
		<div role="radiogroup" aria-label={label} className={cn("inline-flex max-w-full rounded-lg bg-muted p-0.5", className)}>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					role="radio"
					aria-checked={value === option.value}
					onClick={() => onChange(option.value)}
					className={cn(
						"inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[13px] whitespace-nowrap [&_svg]:size-3.5",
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
export function SaveBar({ dirty, busy, onRevert, onSave, left, disabled }: {
	dirty: boolean;
	busy: boolean;
	onRevert: () => void;
	onSave: () => void;
	left?: React.ReactNode;
	disabled?: boolean;
}) {
	return (
		<div className="@container shrink-0 border-t bg-background/95">
			<div className="flex items-center gap-2 px-3 py-3 @md:px-6">
				{left}
				{/* Under 28rem the status text hides; the span stays as the spacer. */}
				<span className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted-foreground @max-md:*:hidden">
					{dirty ? (
						<>
							<span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
							<span className="font-medium whitespace-nowrap text-foreground">Unsaved changes</span>
							<span className="hidden truncate @2xl:inline">· Save runs earpiece check on a copy first</span>
						</>
					) : (
						<span className="truncate">No changes</span>
					)}
				</span>
				<Button variant="ghost" onClick={onRevert} disabled={!dirty || busy}>
					Revert
				</Button>
				<Button onClick={onSave} disabled={!dirty || busy || disabled} className="min-w-20">
					{busy && <Loader2 className="animate-spin" />}
					Save
					<kbd className="ml-1 hidden font-sans text-[11px] opacity-60 @sm:inline">⌘S</kbd>
				</Button>
			</div>
		</div>
	);
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
	return (
		<div className="relative">
			<Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
			<input
				type="search"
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
