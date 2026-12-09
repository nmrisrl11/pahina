import { expect, test, type Page } from "@playwright/test";
import { createBlankResume } from "../../src/data/sample-resume";

async function openLibrary(page: Page) {
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
}

test("keeps the notice and all selection actions reachable at narrow and wide sizes", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await openLibrary(page);
	await page.getByText("Select all", { exact: true }).click();
	await page
		.getByRole("group", { name: "Selected resumes" })
		.getByRole("button", { name: "Export & send" })
		.click();
	await page.getByRole("menuitem", { name: "Backup selected (.json)" }).click();
	const result = page.getByRole("dialog", { name: "Selected resume backup" });
	await expect(result.getByRole("status")).toHaveText("Backup ready · 1 resume");
	const download = page.waitForEvent("download");
	await result.getByRole("button", { name: "Save JSON backup" }).click();
	await download;
	await expect(result.getByRole("status")).toContainText("Download started");
	await expect(page.locator(".workspace-notices").getByRole("status")).toHaveCount(0);
	await result.getByRole("button", { name: "Done", exact: true }).click();
	const toast = page.locator(".workspace-toast");
	await expect(toast.getByRole("status")).toHaveText("Backup download started");
	const close = toast.getByRole("button", { name: "Dismiss message" });
	await close.focus();
	const toolbar = page.getByRole("group", { name: "Selected resumes" });
	const toolbarShadow = await toolbar.evaluate((element) => getComputedStyle(element).boxShadow);
	expect(toolbarShadow).not.toBe("none");
	await expect(toast).toHaveCSS("box-shadow", toolbarShadow);
	await expect(page.locator(".workspace-notices")).toHaveCSS("overflow", "visible");
	const selection = page.getByText("Select all", { exact: true });
	await selection.click();
	await expect(toolbar).toBeHidden();
	const restingY = (await toast.boundingBox())!.y;
	await selection.click();
	await expect(toolbar).toBeVisible();
	await expect.poll(async () => (await toast.boundingBox())!.y).toBeCloseTo(restingY, 0);
	await toolbar.getByRole("button", { name: "Export & send", exact: true }).focus();
	await close.focus();

	for (const viewport of [
		{ width: 1440, height: 900 },
		{ width: 820, height: 900 },
		{ width: 440, height: 740 },
		{ width: 320, height: 700 },
		{ width: 740, height: 360 },
	]) {
		await page.setViewportSize(viewport);
		await expect(toolbar).toBeInViewport({ ratio: 1 });
		await expect(toast).toBeInViewport({ ratio: 1 });
		await expect
			.poll(async () => {
				const noticeBox = (await toast.boundingBox())!;
				const toolbarBox = (await toolbar.boundingBox())!;
				const horizontalGap = noticeBox.x - (toolbarBox.x + toolbarBox.width);
				const verticalGap = toolbarBox.y - (noticeBox.y + noticeBox.height);
				return viewport.width < 640 ? verticalGap : Math.max(horizontalGap, verticalGap);
			})
			.toBeGreaterThanOrEqual(8);
		await expect(toolbar.getByRole("button", { name: "Export & send", exact: true })).toBeEnabled();
		const box = (await toast.boundingBox())!;
		const endGap = viewport.width - box.x - box.width;
		if (viewport.width >= 640) expect(endGap).toBeCloseTo(20, 0);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
	}
	await close.press("Enter");
	await expect(toast).toHaveCount(0);
	await expect(toolbar.getByRole("button", { name: "Export & send", exact: true })).toBeFocused();
});

test("uses the remaining success time after hovering or focusing and times the next notice separately", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.clock.install();
	await openLibrary(page);
	const resume = createBlankResume("Imported draft");
	await page.getByRole("button", { name: "Backup", exact: true }).click();
	await page.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
	await page.locator('input[type="file"]').setInputFiles({
		name: "draft.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify(resume)),
	});
	await page.getByRole("button", { name: "Merge resumes" }).click();
	const toast = page.locator(".workspace-toast");
	await expect(toast.getByRole("status")).toHaveText("1 resume imported.");
	await expect(toast).toHaveCSS("animation-name", "none");
	await page.clock.runFor(2_000);
	await toast.hover();
	await page.clock.fastForward(8_000);
	await expect(toast).toBeVisible();
	await toast.getByRole("button", { name: "Dismiss message" }).focus();
	await page.mouse.move(1, 1);
	await page.clock.fastForward(8_000);
	await expect(toast).toBeVisible();
	await page.evaluate(() => {
		Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
		document.dispatchEvent(new Event("visibilitychange"));
	});
	await page.getByRole("searchbox", { name: "Search resumes" }).focus();
	await page.clock.fastForward(8_000);
	await expect(toast).toBeVisible();
	await page.evaluate(() => {
		Reflect.deleteProperty(document, "hidden");
		document.dispatchEvent(new Event("visibilitychange"));
	});
	await page.clock.runFor(3_100);
	await expect(toast).toHaveCount(0);

	await page.getByRole("button", { name: "Actions for Imported draft" }).click();
	await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "Delete resume", exact: true })
		.click();
	await expect(toast.getByRole("status")).toHaveText("1 resume deleted.");
	await page.clock.runFor(3_000);
	await expect(toast).toBeVisible();
	await page.clock.runFor(2_100);
	await expect(toast).toHaveCount(0);
});

test("keeps a reload action available on a touch viewport until dismissed", async ({
	browser,
	baseURL,
}) => {
	const context = await browser.newContext({
		baseURL,
		hasTouch: true,
		isMobile: true,
		viewport: { width: 320, height: 760 },
	});
	try {
		const page = await context.newPage();
		await page.clock.install();
		await page.route("**/assets/word-exporter-*.js", (route) => route.abort());
		await page.goto("/");
		await page.getByRole("button", { name: "Export", exact: true }).tap();
		await page.getByRole("menuitem", { name: "Word (.docx)", exact: true }).tap();
		const toast = page.locator(".workspace-toast");
		await expect(toast.getByRole("alert")).toContainText("This part of Pahina couldn’t load");
		const reload = toast.getByRole("button", { name: "Reload Pahina" });
		await expect(reload).toBeInViewport();
		await page.clock.fastForward(20_000);
		await expect(reload).toBeVisible();
		const close = toast.getByRole("button", { name: "Dismiss message" });
		expect((await close.boundingBox())?.height).toBeGreaterThanOrEqual(44);
		await close.tap();
		await expect(toast).toHaveCount(0);
	} finally {
		await context.close();
	}
});
