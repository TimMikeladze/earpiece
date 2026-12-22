import { parse } from "yaml";
import { Plus } from "lucide-react";
import example from "../../../../../config.example.yaml?raw";
import { commandToForm } from "../../../shared/command";
import type { CommandForm } from "../../../shared/types";

// The commands in config.example.yaml, so the app and the docs offer the same ones.
const RECIPES = Object.entries((parse(example) as { commands: Record<string, unknown> }).commands).map(([name, value]) => commandToForm(name, value));

export function Recipes({ taken, onPick }: { taken: string[]; onPick: (form: CommandForm) => void }) {
	const offered = RECIPES.filter((recipe) => !taken.includes(recipe.name));
	if (!offered.length) return null;
	return (
		<div className="@container w-full">
			<div className="grid grid-cols-1 gap-2 text-left @md:grid-cols-2">
				{offered.map((recipe) => (
					<button key={recipe.name} type="button" onClick={() => onPick(structuredClone(recipe))} className="flex items-start gap-2.5 rounded-xl border bg-card px-3.5 py-2.5 text-left hover:bg-muted/50">
						<Plus className="mt-0.5 size-3.5 shrink-0 text-primary" />
						<span className="flex min-w-0 flex-col">
							<span className="truncate text-[13px] font-medium">“{recipe.triggers[0]}”</span>
							<span className="text-xs leading-snug text-muted-foreground">{recipe.description}</span>
						</span>
					</button>
				))}
			</div>
		</div>
	);
}
