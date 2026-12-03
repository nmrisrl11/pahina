import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4175";

export default defineConfig({
	testDir: "./tests/browser",
	outputDir: "./temp/playwright",
	use: { baseURL, browserName: "chromium" },
	webServer: {
		command: "npm run preview -- --host 127.0.0.1 --port 4175 --strictPort",
		url: baseURL,
	},
});
