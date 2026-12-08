import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4175";

export default defineConfig({
	testDir: "./tests/browser",
	outputDir: "./temp/playwright",
	// Most browser tests intercept network requests. Offline tests opt into the worker.
	use: { baseURL, browserName: "chromium", serviceWorkers: "block" },
	webServer: {
		command: "npm run preview -- --host 127.0.0.1 --port 4175 --strictPort",
		url: baseURL,
	},
});
