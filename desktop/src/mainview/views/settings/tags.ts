import type { ToolInfo } from "../../../shared/types";

// The same three tags the server prints in tool descriptions.
export function toolTag(tool: Pick<ToolInfo, "readOnly" | "needsApproval"> | undefined) {
	if (tool?.readOnly) return { label: "read-only", tone: "ok" as const, text: "text-ok" };
	if (tool?.needsApproval) return { label: "needs approval", tone: "warn" as const, text: "text-warn" };
	return { label: "changes things", tone: "muted" as const, text: "text-muted-foreground" };
}
