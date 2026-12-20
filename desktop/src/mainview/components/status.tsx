import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import type { ActivityEntry, CheckState } from "../../shared/types";
import { cn } from "@/lib/utils";

export function StateIcon({ state, className }: { state: CheckState; className?: string }) {
	if (state === "ok") return <CircleCheck aria-label="OK" className={cn("size-4 shrink-0 text-ok", className)} />;
	if (state === "warn") return <TriangleAlert aria-label="Check" className={cn("size-4 shrink-0 text-warn", className)} />;
	return <CircleX aria-label="Problem" className={cn("size-4 shrink-0 text-destructive", className)} />;
}

const OUTCOME: Record<ActivityEntry["outcome"], { label: string; className: string }> = {
	ok: { label: "ok", className: "text-ok" },
	refused: { label: "waited", className: "text-warn" },
	invalid: { label: "refused", className: "text-destructive" },
	error: { label: "failed", className: "text-destructive" },
};

export function OutcomeTag({ entry }: { entry: ActivityEntry }) {
	const screen = entry.tool === "freefall_observe" || entry.tool === "freefall_decide";
	const tag = screen && entry.outcome === "ok" ? { label: "screen", className: "text-screen" } : OUTCOME[entry.outcome];
	return <span className={cn("shrink-0 text-xs font-semibold", tag.className)}>{tag.label}</span>;
}
