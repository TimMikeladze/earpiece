import { useState } from "react";
import { Mic, X } from "lucide-react";
import type { CommandForm, ParamInfo, ToolInfo } from "../../../shared/types";
import { cleanProjects, missingArgs, paramDescription, placeholderIssues } from "../../../shared/command";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const UNSET = "\u0000unset";
const spokenParam = (value: string) => /^\{([A-Za-z_][\w-]*)\}$/.exec(value)?.[1];

// Every argument the tool takes, whether or not the command sets it. The server only
// passes on what's set here, so an argument is preset, filled from speech, or left out.
export function ToolArgs({ form, tool, set }: { form: CommandForm; tool: ToolInfo | undefined; set: (patch: Partial<CommandForm>) => void }) {
	const [showAll, setShowAll] = useState(false);
	const chosen = cleanProjects(form);
	const value = (key: string) => form.args.find((arg) => arg.key === key)?.value ?? "";
	const keys = [...new Set([...(tool?.params ?? []), ...form.args.map((arg) => arg.key)])];
	const shown = (key: string) => showAll || tool?.required.includes(key) || form.args.some((arg) => arg.key === key);
	const hidden = keys.filter((key) => !shown(key)).length;
	const missing = missingArgs(form, tool);
	if (!keys.length) return null;

	function withArg(key: string, next: string) {
		if (next === "") return form.args.filter((arg) => arg.key !== key);
		const type = tool?.info[key]?.type;
		const existing = form.args.find((arg) => arg.key === key);
		if (existing) return form.args.map((arg) => (arg.key === key ? { ...arg, value: next, type: type ?? arg.type } : arg));
		return [...form.args, { key, value: next, type }];
	}

	// Adds a param for the argument and points the argument at it.
	function fromSpeech(key: string) {
		const declared = form.params.some((param) => param.name === key) || (key === "project" && chosen.length > 0);
		const description = tool?.info[key]?.description || paramDescription(key);
		set({
			args: withArg(key, `{${key}}`),
			params: declared ? form.params : [...form.params, { name: key, description, optional: !tool?.required.includes(key) }],
		});
	}

	// Drops the param along with the argument when nothing else uses it.
	function clear(key: string, param: string) {
		const args = withArg(key, "");
		const unused = placeholderIssues({ ...form, args }).unused.includes(param);
		set({ args, params: unused ? form.params.filter((other) => other.name !== param) : form.params });
	}

	return (
		<div className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3">
			<p className="text-xs text-muted-foreground">
				Type a value to always use it, or press <Mic className="inline size-3 align-[-1px]" aria-label="the microphone" /> to fill it from what you say.
			</p>
			{keys.filter(shown).map((key) => {
				const info: ParamInfo = tool?.info[key] ?? {};
				const current = value(key);
				const spoken = spokenParam(current);
				const fromProjects = key === "project" && !current && chosen.length > 0;
				const choices = info.enum ?? (info.type === "boolean" ? ["true", "false"] : null);
				const required = tool?.required.includes(key);
				return (
					<div key={key} className="grid grid-cols-1 items-start gap-1 @md:grid-cols-[9rem_minmax(0,1fr)] @md:gap-2">
						<label htmlFor={`arg-${key}`} className="truncate font-mono text-xs @md:pt-2" title={key}>
							{key}
							{required && !fromProjects && <span className="text-destructive" aria-label="required"> *</span>}
						</label>
						<div className="flex min-w-0 flex-col gap-1">
							<div className="flex items-center gap-1.5">
								{spoken ? (
									<span id={`arg-${key}`} className="inline-flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/8 pr-1 pl-2.5 text-[13px]">
										<Mic className="size-3.5 shrink-0 text-primary" />
										<span className="min-w-0 flex-1 truncate">
											{spoken === "project" && chosen.length ? "The command's project" : <>What you say for <code className="font-mono text-xs">{spoken}</code></>}
										</span>
										<Button variant="ghost" size="icon-xs" aria-label={`Clear ${key}`} onClick={() => clear(key, spoken)}>
											<X />
										</Button>
									</span>
								) : choices ? (
									<Select value={current || UNSET} onValueChange={(next) => set({ args: withArg(key, next === UNSET ? "" : next) })}>
										<SelectTrigger id={`arg-${key}`} className="w-full bg-background">
											<SelectValue />
										</SelectTrigger>
										<SelectContent position="popper">
											<SelectItem value={UNSET} className="text-muted-foreground">Not set</SelectItem>
											{choices.map((choice) => <SelectItem key={choice} value={choice}>{choice}</SelectItem>)}
										</SelectContent>
									</Select>
								) : (
									<Input
										id={`arg-${key}`}
										className="bg-background"
										aria-invalid={missing.includes(key) && form.args.length > 0 ? true : undefined}
										placeholder={fromProjects ? (chosen.length === 1 ? `${chosen[0]} (from Projects)` : "One of Projects, picked by the assistant") : required ? "Required" : "Not set"}
										value={current}
										onChange={(e) => set({ args: withArg(key, e.target.value) })}
									/>
								)}
								{/* Spoken params are text, so a number or a switch can't take one. */}
								{!spoken && !fromProjects && (info.type ?? "string") === "string" && (
									<Button variant="outline" size="icon" aria-label={`Fill ${key} from what you say`} title="Fill from what you say" onClick={() => fromSpeech(key)}>
										<Mic />
									</Button>
								)}
							</div>
							{info.description && <p className={cn("text-[11.5px] leading-snug text-muted-foreground")}>{info.description}</p>}
						</div>
					</div>
				);
			})}
			{hidden > 0 && (
				<Button variant="ghost" size="xs" className="self-start text-muted-foreground" onClick={() => setShowAll(true)}>
					Show {hidden} optional {hidden === 1 ? "argument" : "arguments"}
				</Button>
			)}
		</div>
	);
}
