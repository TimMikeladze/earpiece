import type { callMcp, ToolResult } from "../mcp-client.js";

export type ToolArguments = Record<string, unknown>;

export interface ParameterSchema {
  type: string;
  description?: string;
  items?: ParameterSchema;
  default?: unknown;
  enum?: readonly string[];
}

export interface CommandOptions {
  cwd?: string;
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
}

export interface CommandResult {
  ok: boolean;
  code: number | string;
  timedOut: boolean;
  stdout: string;
  stderr: string;
}

export type Exec = (bin: string, args: readonly string[], options?: CommandOptions) => Promise<CommandResult>;

export interface AdapterContext {
  exec: Exec;
  which: (bin: string) => Promise<string>;
  mcp: typeof callMcp;
}

interface ActionOptions {
  description: string;
  params?: Record<string, ParameterSchema>;
  required?: readonly string[];
  readOnly?: boolean;
  needsApproval?: boolean;
}

export type Action<Args extends ToolArguments = ToolArguments> = ActionOptions & (
  | {
    args(args: Args): readonly (string | number | boolean | null | undefined)[];
    cwd?(args: Args): string;
    format?(stdout: string, args: Args): string;
    timeoutMs?: number;
    run?: never;
  }
  | {
    run(ctx: AdapterContext, args: Args): string | ToolResult | Promise<string | ToolResult>;
    args?: never;
  }
);

export interface Adapter {
  enabled?: boolean;
  name: string;
  label?: string;
  bin: string;
  binEnv?: string;
  actions: Record<string, Action>;
}
