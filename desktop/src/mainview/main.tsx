import { createRoot } from "react-dom/client";
import "./index.css";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import Popover from "./views/Popover";
import Report from "./views/Report";
import Settings from "./views/Settings";

const [view, param] = location.hash.slice(1).split("/");
document.documentElement.classList.toggle("popover", view === "popover");

// Follow the system's light or dark appearance.
const dark = matchMedia("(prefers-color-scheme: dark)");
// ?theme=dark or ?theme=light forces one, for the browser preview.
const forced = new URLSearchParams(location.search).get("theme");
const applyTheme = () => document.documentElement.classList.toggle("dark", forced ? forced === "dark" : dark.matches);
applyTheme();
dark.addEventListener("change", applyTheme);

function App() {
	if (view === "report") return <Report initialId={param ? decodeURIComponent(param) : undefined} />;
	if (view === "settings") return <Settings />;
	return <Popover />;
}

createRoot(document.getElementById("root")!).render(
	<TooltipProvider>
		<App />
		<Toaster position="bottom-center" />
	</TooltipProvider>,
);
