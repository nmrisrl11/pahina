import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/plus-jakarta-sans";
import { App } from "@/App";
import "@/index.css";

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<App />
	</StrictMode>,
);

void import("@/db/seed")
	.then(({ seedInitialResume }) => seedInitialResume())
	.catch((error: unknown) => {
		console.error("Could not initialize local resume storage.", error);
	});
