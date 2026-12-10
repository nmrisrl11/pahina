import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

const pdfPath =
	/\/(?:pdf-exporter-|pdf\.worker-|forme(?:\.wasm-|_bg-)|brotli_dec_wasm_bg-|liberation-|noto-sans-sc-)/u;

async function cachedPaths(page: Page) {
	return page.evaluate(async () => {
		const names = await caches.keys();
		const appCaches = names.filter(
			(key) => key.startsWith("pahina-offline-") || key === "pahina-on-demand-assets",
		);
		const requests = await Promise.all(
			appCaches.map(async (key) => (await caches.open(key)).keys()),
		);
		return requests.flat().map(({ url }) => new URL(url).pathname);
	});
}

for (const width of [390, 1440]) {
	test(`reopens the Library and saves edits offline at ${width}px`, async ({ context, page }) => {
		await page.setViewportSize({ width, height: 844 });
		if (width === 390) {
			await context.addInitScript(() =>
				Object.defineProperty(navigator, "standalone", { value: true }),
			);
		}
		const startupPdfRequests: string[] = [];
		context.on("request", (request) => {
			const path = new URL(request.url()).pathname;
			if (pdfPath.test(path)) startupPdfRequests.push(path);
		});
		await page.goto("/");
		await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
		await expect(page.getByText("Pahina is ready to use offline.")).toBeVisible();
		const cached = await cachedPaths(page);
		expect(cached.some((path) => /\/workspace-editor-[^/]+\.js$/u.test(path))).toBe(true);
		expect(cached.some((path) => /inter-latin-wght-normal.*\.woff2$/u.test(path))).toBe(true);
		expect(cached.some((path) => /newsreader-latin-wght-normal.*\.woff2$/u.test(path))).toBe(true);
		expect(cached.some((path) => /plus-jakarta-sans-latin-wght-normal.*\.woff2$/u.test(path))).toBe(
			true,
		);
		expect(cached.filter((path) => pdfPath.test(path))).toEqual([]);
		expect(startupPdfRequests).toEqual([]);

		await page.close();
		await context.setOffline(true);
		const reopened = await context.newPage();
		await reopened.setViewportSize({ width, height: 844 });
		const response = await reopened.goto("/");
		expect(response?.fromServiceWorker()).toBe(true);
		await reopened.getByRole("link", { name: /^Sample resume/u }).click();
		const name = reopened.getByRole("textbox", { name: "Full name" });
		await name.fill("Mara Reyes");
		await expect(reopened.getByText("Saved locally", { exact: true })).toBeVisible();
		if (width === 390) await reopened.getByRole("tab", { name: "Preview" }).click();
		const sheet = reopened.getByRole("article", { name: "Resume sheet" });
		await expect(sheet.getByRole("heading", { name: "Mara Reyes" })).toBeVisible();
		const fontLoaded = await reopened.evaluate(async () => {
			const faces = await document.fonts.load(
				'700 18px "Plus Jakarta Sans Variable"',
				"Mara Reyes",
			);
			return faces.length > 0 && faces.every((face) => face.status === "loaded");
		});
		expect(fontLoaded).toBe(true);
		await reopened.reload();
		await expect(name).toHaveValue("Mara Reyes");
		await reopened.getByRole("button", { name: "Export", exact: true }).click();
		const downloading = reopened.waitForEvent("download");
		await reopened.getByRole("menuitem", { name: "Markdown (.md)", exact: true }).click();
		const markdown = await downloading;
		expect(markdown.suggestedFilename()).toBe("Mara Reyes - Resume.md");
		expect(await readFile(await markdown.path(), "utf8")).toMatch(/^# Mara Reyes\n/u);
		expect(startupPdfRequests).toEqual([]);
	});
}

test("exports and imports a selected JSON backup on first use offline", async ({
	context,
	page,
}) => {
	await page.goto("/");
	await expect(page.getByText("Pahina is ready to use offline.")).toBeVisible();
	await context.setOffline(true);
	await page.reload();
	await page.getByRole("button", { name: /^Resume switcher:/u }).click();
	await page.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
	const snapshots = page.getByRole("dialog", { name: "Resume snapshots" });
	await snapshots.getByRole("textbox", { name: "Snapshot name" }).fill("Saved offline");
	await snapshots.getByRole("button", { name: "Save snapshot" }).click();
	await expect(snapshots.getByText("Snapshot saved")).toBeVisible();
	await page.keyboard.press("Escape");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("link", { name: /^Sample resume/u }).hover();
	await page
		.locator("label")
		.filter({
			has: page.getByRole("checkbox", { name: "Select Sample resume", exact: true }),
		})
		.click();
	await page
		.getByRole("group", { name: "Selected resumes" })
		.getByRole("button", { name: "Export & send" })
		.click();
	const backupItem = page.getByRole("menuitem", { name: "Backup selected (.json)" });
	await expect(backupItem).toBeVisible();
	expect(
		await backupItem.evaluate((item) => {
			const text = document.createRange();
			text.selectNodeContents(item);
			return text.getClientRects().length;
		}),
	).toBe(1);
	await backupItem.click();
	const backupDialog = page.getByRole("dialog", { name: "Selected resume backup" });
	const downloading = page.waitForEvent("download");
	await backupDialog.getByRole("button", { name: "Save JSON backup" }).click();
	const backup = await downloading;
	await backupDialog.getByRole("button", { name: "Done" }).click();
	await page.getByRole("button", { name: "Backup", exact: true }).click();
	await page.getByRole("menuitem", { name: "Import JSON" }).click();
	await page.locator('input[type="file"]').setInputFiles({
		name: backup.suggestedFilename(),
		mimeType: "application/json",
		buffer: await readFile(await backup.path()),
	});
	await expect(page.getByRole("dialog").getByRole("status")).toContainText("Includes 1 snapshot.");
	await page.getByRole("button", { name: "Merge resumes" }).click();
	await page.getByRole("link", { name: /^Sample resume \(Imported\)/u }).click();
	await page.getByRole("button", { name: /^Resume switcher:/u }).click();
	await page.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
	await expect(page.getByRole("button", { name: /^Saved offline /u })).toBeVisible();
});

test("opens and saves a cover letter on first use offline", async ({ context, page }) => {
	await page.goto("/");
	await expect(page.getByText("Pahina is ready to use offline.")).toBeVisible();
	await context.setOffline(true);
	await page.getByRole("button", { name: /^Resume switcher:/u }).click();
	await page.getByRole("menuitem", { name: "Cover letter", exact: true }).click();
	await page.getByRole("button", { name: "New letter" }).click();
	await page.getByRole("textbox", { name: "Letter text" }).fill("An offline cover letter.");
	await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
	await page.reload();
	await expect(page.getByRole("textbox", { name: "Letter text" })).toHaveValue(
		"An offline cover letter.",
	);
});

test("downloads PDF on demand and reuses the downloaded renderer offline", async ({
	context,
	page,
}) => {
	await page.goto("/");
	await expect(page.getByText("Pahina is ready to use offline.")).toBeVisible();
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("button", { name: "New resume", exact: true }).click();
	await page
		.getByRole("dialog", { name: "New resume" })
		.getByRole("button", { name: "Original", exact: true })
		.click();
	await page.getByRole("textbox", { name: "Full name" }).fill("Mara Reyes");
	await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
	const openPdf = async () => {
		await page.getByRole("button", { name: "Export", exact: true }).click();
		await page.getByRole("menuitem", { name: "Download PDF", exact: true }).click();
	};

	await context.setOffline(true);
	await openPdf();
	await expect(page.getByRole("alert")).toContainText("Reconnect to load PDF download");
	await context.setOffline(false);
	// A failed dynamic import is remembered for the current document.
	await page.reload();
	const download = page.waitForEvent("download");
	await openPdf();
	expect((await download).suggestedFilename()).toMatch(/\.pdf$/u);
	await expect
		.poll(async () =>
			(await cachedPaths(page)).some((path) => /forme\.wasm-.*\.brotli$/u.test(path)),
		)
		.toBe(true);

	await context.setOffline(true);
	await page.reload();
	const offlineDownload = page.waitForEvent("download");
	await openPdf();
	expect((await offlineDownload).suggestedFilename()).toMatch(/\.pdf$/u);
});
