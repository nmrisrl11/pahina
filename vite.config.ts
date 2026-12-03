import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [react(), tailwindcss()],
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
						{
							name: "workspace-vendor",
							test: /[/\\]node_modules[/\\](?:@dnd-kit|@radix-ui|dexie|dexie-react-hooks|radix-ui|zod)[/\\]/u,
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
