import { createRoot } from "react-dom/client";
import "./index.css";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "@/components/error-boundary";
import Settings from "./views/Settings";

// Follow the system's light or dark appearance.
const dark = matchMedia("(prefers-color-scheme: dark)");
// ?theme=dark or ?theme=light forces one, for the browser preview.
const forced = new URLSearchParams(location.search).get("theme");
const applyTheme = () => document.documentElement.classList.toggle("dark", forced ? forced === "dark" : dark.matches);
applyTheme();
dark.addEventListener("change", applyTheme);

createRoot(document.getElementById("root")!).render(
	<ErrorBoundary>
		<TooltipProvider>
			<Settings />
			{/* Clear of the Save bar. */}
			<Toaster position="bottom-center" offset={{ bottom: 76 }} />
		</TooltipProvider>
	</ErrorBoundary>,
);
