import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { offlineBuild } from "./scripts/offline-build.ts";

export default defineConfig({
	// Hash routes only request the root document. Unknown paths should return HTTP 404.
	appType: "mpa",
	plugins: [react(), tailwindcss(), offlineBuild()],
	worker: { format: "es" },
	build: {
		rolldownOptions: {
			input: {
				app: fileURLToPath(new URL("./index.html", import.meta.url)),
				notFound: fileURLToPath(new URL("./404.html", import.meta.url)),
			},
			output: {
				codeSplitting: {
					groups: [
						{ name: "react", test: /[/\\]node_modules[/\\](?:react|react-dom|scheduler)[/\\]/u },
						{ name: "editor-dnd", test: /[/\\]node_modules[/\\]@dnd-kit[/\\]/u },
						{
							name: "workspace-data",
							test: /[/\\]node_modules[/\\](?:dexie|dexie-react-hooks|zod)[/\\]/u,
						},
					],
				},
			},
		},
	},
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
});
