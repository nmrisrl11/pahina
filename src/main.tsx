import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/plus-jakarta-sans";
import { App } from "@/App";
import { initializeAppInstall } from "@/lib/app-install";
import "@/index.css";

initializeAppInstall();
createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
