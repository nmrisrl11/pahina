import { configDefaults, defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

export default mergeConfig(
	viteConfig,
	defineConfig({
		test: {
			exclude: [...configDefaults.exclude, "temp/**"],
			setupFiles: ["fake-indexeddb/auto"],
			passWithNoTests: true,
		},
	}),
);
