import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

// Without this a render error leaves an empty window.
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
	state = { error: null as Error | null };
	static getDerivedStateFromError(error: Error) {
		return { error };
	}
	render() {
		if (!this.state.error) return this.props.children;
		return (
			<div className="flex h-screen flex-col items-center justify-center gap-3 p-10 text-center">
				<p className="text-sm font-medium">Earpiece couldn't show this window</p>
				<p className="max-w-md font-mono text-xs break-words text-muted-foreground">{this.state.error.message}</p>
				<Button size="sm" onClick={() => location.reload()}>
					Reload
				</Button>
			</div>
		);
	}
}
