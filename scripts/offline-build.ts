import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

const offlineEntries = [
	"/src/features/library/library-downloads.ts",
	"/src/features/workspace/workspace-editor.tsx",
	"/src/features/workspace/workspace-dialogs.tsx",
	"/src/lib/exporters/text-exporter.ts",
	"/src/lib/exporters/markdown-exporter.ts",
];
const installFiles = [
	"/site.webmanifest",
	"/favicon.svg",
	"/favicon.ico",
	"/apple-touch-icon.png",
	"/icons/favicon-16x16.png",
	"/icons/favicon-32x32.png",
	"/icons/icon-192.png",
	"/icons/icon-512.png",
	"/icons/icon-maskable-512.png",
];

export function offlineBuild(): Plugin {
	return {
		name: "pahina-offline",
		apply: "build",
		writeBundle: {
			order: "post",
			handler({ dir }, bundle) {
				if (!dir) this.error("Offline Pahina needs a build output directory.");
				const shell = readFileSync(join(dir, "index.html"), "utf8");
				const assets = readdirSync(join(dir, "assets"))
					.sort()
					.map((file) => `/assets/${file}`);
				// Use the paths Vite actually wrote for HTML, including module preloads and CSS.
				const core = new Set(
					Array.from(shell.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/gu), ([, path]) => path),
				);
				const visited = new Set<string>();
				const visit = (file: string) => {
					if (visited.has(file)) return;
					visited.add(file);
					const chunk = bundle[file];
					if (chunk?.type !== "chunk") this.error(`Missing offline module: ${file}`);
					core.add(`/${file}`);
					for (const css of chunk.viteMetadata?.importedCss ?? []) core.add(`/${css}`);
					for (const imported of chunk.imports) visit(imported);
				};
				for (const entry of offlineEntries) {
					const chunk = Object.values(bundle).find(
						(output) =>
							output.type === "chunk" &&
							output.facadeModuleId?.replaceAll("\\", "/").endsWith(entry),
					);
					if (!chunk) this.error(`Missing offline entry: ${entry}`);
					visit(chunk.fileName);
				}

				// The WOFF2 files are the screen fonts. Direct PDF uses separate compressed font assets.
				const precache = [
					...new Set([
						...core,
						...assets.filter((path) => path.endsWith(".woff2")),
						...installFiles,
					]),
				].sort();
				const worker = readFileSync(new URL("./offline-worker.js", import.meta.url), "utf8");
				const version = createHash("sha256")
					.update(worker)
					.update(shell)
					.update(JSON.stringify({ assets, precache }));
				for (const path of installFiles) version.update(readFileSync(join(dir, path.slice(1))));
				const settings = { version: version.digest("hex").slice(0, 16), shell, assets, precache };
				writeFileSync(
					join(dir, "sw.js"),
					`const offlineBuild = ${JSON.stringify(settings)};\n${worker}`,
				);
			},
		},
	};
}
