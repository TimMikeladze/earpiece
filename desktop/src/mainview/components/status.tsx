import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import type { CheckState } from "../../shared/types";
import { cn } from "@/lib/utils";

export function StateIcon({ state, className }: { state: CheckState; className?: string }) {
	if (state === "ok") return <CircleCheck aria-label="OK" className={cn("size-4 shrink-0 text-ok", className)} />;
	if (state === "warn") return <TriangleAlert aria-label="Check" className={cn("size-4 shrink-0 text-warn", className)} />;
	return <CircleX aria-label="Problem" className={cn("size-4 shrink-0 text-destructive", className)} />;
}
