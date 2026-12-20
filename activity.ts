import { appendFile, mkdir, rename, stat } from "node:fs/promises";
import { dirname, join, basename, extname } from "node:path";

// One JSON line per tool call, read by the desktop app's status check and icon.
// Image data is counted, never written. String arguments and results are clipped.

export type ActivityOutcome = "ok" | "error" | "refused" | "invalid";

export interface ActivityEntry {
  at: string;
  pid: number;
  tool: string;
  adapter: string | null;
  readOnly: boolean;
  needsApproval: boolean;
  confirmed: boolean | null;
  args: Record<string, unknown>;
  outcome: ActivityOutcome;
  ms: number;
  images: number;
  result: string;
}

export const ACTIVITY_CLIP = 200;
export const ACTIVITY_ROTATE_BYTES = 5 * 1024 * 1024;

export function clipText(text: string, limit = ACTIVITY_CLIP) {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

export function summarizeArgs(args: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(args).map(([key, value]) => {
    if (typeof value === "string") return [key, clipText(value)];
    if (value === null || typeof value === "number" || typeof value === "boolean") return [key, value];
    return [key, clipText(JSON.stringify(value) ?? "")];
  }));
}

// activity.jsonl rotates to activity.1.jsonl, replacing the previous rotation.
export function rotatedPath(file: string) {
  const extension = extname(file);
  return join(dirname(file), `${basename(file, extension)}.1${extension}`);
}

export async function recordActivity(file: string, entry: ActivityEntry): Promise<void> {
  try {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    const size = await stat(file).then((info) => info.size, () => 0);
    if (size >= ACTIVITY_ROTATE_BYTES) await rename(file, rotatedPath(file));
    await appendFile(file, JSON.stringify(entry) + "\n", { mode: 0o600 });
  } catch (error) {
    // The journal is for the desktop app. A tool call never fails because of it.
    process.stderr.write(`earpiece: could not write activity journal ${file}: ${error instanceof Error ? error.message : String(error)}\n`);
  }
}
