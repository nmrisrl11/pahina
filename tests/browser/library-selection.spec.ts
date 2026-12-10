import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { createBlankResume } from "../../src/data/sample-resume";
import type { BackupEnvelope } from "../../src/schemas/backup-schema";

async function exportBackup(page: Page, item: "Export all" | "Export draft") {
	const downloading = page.waitForEvent("download");
	if (item === "Export all") {
		await page.getByRole("button", { name: "Backup", exact: true }).click();
		await page.getByRole("menuitem", { name: item, exact: true }).click();
	} else {
		await page.getByRole("button", { name: item, exact: true }).click();
	}
	const download = await downloading;
	return JSON.parse(await readFile(await download.path(), "utf-8")) as BackupEnvelope;
}

test("reads Library summaries once on entry and loads editor switcher summaries on demand", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const getAll = IDBIndex.prototype.getAll;
		IDBIndex.prototype.getAll = function (...args) {
			if (this.objectStore.name === "resumeSummaries") performance.mark("library-summary-read");
			return getAll.apply(this, args);
		};

		const observer = new MutationObserver(() => {
			const main = document.getElementById("workspace-main");
			if (main?.textContent?.includes("Opening Library…")) {
				performance.mark("library-loading-view");
			}
			if (main?.textContent?.includes("No resumes yet")) {
				performance.mark("library-empty-view");
			}
		});
		observer.observe(document, { childList: true, subtree: true });
	});
	const readCount = () =>
		page.evaluate(() => performance.getEntriesByName("library-summary-read").length);

	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
	expect(await readCount()).toBe(0);
	const switcher = page.getByRole("button", { name: /^Resume switcher/ });
	await switcher.press("Enter");
	await expect(page.getByRole("menuitemradio", { name: "Sample resume" })).toBeFocused();
	await expect.poll(readCount).toBe(1);
	await page.keyboard.press("Escape");

	await page.getByRole("link", { name: "Library", exact: true }).click();
	const sample = page.getByRole("link", { name: /^Sample resume/ });
	await expect(sample).toBeFocused();
	await page.reload();
	await expect(sample).toBeVisible();
	expect(await readCount()).toBe(1);
	expect(
		await page.evaluate(() =>
			performance
				.getEntriesByType("mark")
				.filter(({ name }) => /library-(loading|empty)-view/u.test(name)),
		),
	).toEqual([]);

	await page.getByRole("button", { name: "Backup", exact: true }).click();
	await page.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
	await page.locator('input[type="file"]').setInputFiles({
		name: "legacy.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify({ ...createBlankResume(), title: "  " })),
	});
	await page.getByRole("button", { name: "Merge resumes" }).click();
	await expect(page.getByRole("link", { name: /^Untitled resume/ })).toBeVisible();
});

test("reveals selection next to the menu without moving the resume on mouse-first layouts", async ({
	page,
}) => {
	await page.goto("/");
	const library = page.getByRole("link", { name: "Library", exact: true });
	await library.click();
	await page.getByRole("button", { name: "New resume" }).click();
	await page
		.getByRole("dialog", { name: "New resume" })
		.getByRole("button", { name: "Original", exact: true })
		.click();
	await library.click();

	const heading = page.getByRole("heading", { name: "Library" });
	const sample = page.getByRole("checkbox", { name: "Select Sample resume", exact: true });
	const blank = page.getByRole("checkbox", { name: "Select Untitled resume", exact: true });
	const sampleControl = page.locator("label").filter({ has: sample });
	const blankControl = page.locator("label").filter({ has: blank });
	const sampleLink = page.getByRole("link", { name: /^Sample resume/ });
	const blankLink = page.getByRole("link", { name: /^Untitled resume/ });
	const sampleRow = page.getByRole("listitem").filter({ has: sample });
	const documentIcon = sampleRow.locator(".library-row-document");
	const actions = sampleRow.getByRole("button", { name: "Actions for Sample resume" });

	for (const width of [1280, 820]) {
		await page.setViewportSize({ width, height: 800 });
		await page.mouse.move(0, 0);
		await blankLink.focus();
		await expect(page.getByRole("checkbox", { name: "Select all resumes" })).toBeVisible();
		await expect(sampleControl).toHaveCSS("opacity", "0");
		await expect(sampleControl).toHaveCSS("pointer-events", "none");
		await expect(blankControl).toHaveCSS("opacity", "0");
		await expect(documentIcon).toBeVisible();
		const beforeHover = await sampleLink.boundingBox();
		const leading = await documentIcon.boundingBox();
		const row = await sampleRow.boundingBox();
		const menu = await actions.boundingBox();
		const count = await page.getByText("2 resumes", { exact: true }).boundingBox();
		expect(leading!.x - row!.x).toBe(12);
		expect(leading!.x).toBe(count!.x);

		await sampleLink.hover();
		await expect(sampleControl).toHaveCSS("opacity", "1");
		await expect(sampleControl).toHaveCSS("pointer-events", "auto");
		await expect(blankControl).toHaveCSS("opacity", "0");
		await expect(documentIcon).toBeVisible();
		const control = await sampleControl.boundingBox();
		expect(control!.x).toBe(beforeHover!.x + beforeHover!.width);
		expect(control!.x + control!.width).toBe(menu!.x);
		expect(await sampleLink.boundingBox()).toEqual(beforeHover);
		expect(await documentIcon.boundingBox()).toEqual(leading);
		expect(await actions.boundingBox()).toEqual(menu);
	}

	await page.mouse.move(0, 0);
	await sampleLink.focus();
	await page.keyboard.press("Tab");
	await expect(sample).toBeFocused();
	await expect(sampleControl).toHaveCSS("opacity", "1");
	await sample.press("Space");
	await expect(sample).toBeChecked();
	await heading.focus();
	await expect(sampleControl).toHaveCSS("opacity", "1");
	await expect(blankControl).toHaveCSS("opacity", "1");
	await expect(documentIcon).toBeVisible();
	await page.getByRole("button", { name: "Clear", exact: true }).press("Enter");
	await expect(sampleControl).toHaveCSS("opacity", "0");
	await expect(blankControl).toHaveCSS("opacity", "0");
	await expect(documentIcon).toBeVisible();

	await page.setViewportSize({ width: 390, height: 800 });
	await heading.focus();
	await expect(sampleControl).toHaveCSS("opacity", "1");
	await expect(documentIcon).toBeVisible();
});

test("keeps selections across sort and Show more, clears them on search, and deletes only confirmed IDs", async ({
	page,
}) => {
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	const backup = await exportBackup(page, "Export all");
	const [sample] = backup.resumes;
	const fixture = Array.from({ length: 61 }, (_, index) => ({
		...sample,
		id: randomUUID(),
		title: index === 60 ? "Zulu" : `Role ${Math.max(1, index).toString().padStart(2, "0")}`,
		isSample: false,
		createdAt: 1_000,
		updatedAt: 1_000 + index,
	}));
	await page.getByRole("button", { name: "Backup", exact: true }).click();
	await page.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
	await page.locator('input[type="file"]').setInputFiles({
		name: "selection-fixture.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify({ ...backup, resumes: fixture })),
	});
	await page.getByRole("button", { name: "Merge resumes" }).click();

	const select = page.getByRole("checkbox", { name: /^Select (all|60) resumes$/u });
	const dock = page.getByRole("group", { name: "Selected resumes" });
	const deleteSelected = dock.getByRole("button", { name: "Delete selected resumes" });
	const zulu = page.getByRole("checkbox", { name: "Select Zulu", exact: true });
	const search = page.getByRole("searchbox", { name: "Search resumes" });
	await expect(dock).toHaveCount(0);
	await expect(select).toHaveAccessibleName("Select 60 resumes");
	await expect(page.getByText("Select 60", { exact: true })).toBeVisible();
	await select.press("Space");
	await expect(
		page.getByRole("list", { name: "Saved resumes" }).getByRole("checkbox", { checked: true }),
	).toHaveCount(60);
	await expect(dock).toBeInViewport({ ratio: 1 });
	const goToActions = page.getByRole("button", { name: "Go to selection actions" });
	await goToActions.focus();
	await goToActions.press("Enter");
	await expect(dock.getByRole("button", { name: "Export & send", exact: true })).toBeFocused();
	await page.evaluate(() => window.scrollTo(0, 700));
	await expect(dock).toBeInViewport({ ratio: 1 });
	await dock.getByRole("button", { name: "Clear", exact: true }).click();
	await expect(dock).toHaveCount(0);
	await expect(select).toBeFocused();
	expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(600);
	await zulu.press("Space");
	await expect(select).toHaveJSProperty("indeterminate", true);
	await expect(page.getByRole("button", { name: "Actions for Zulu" })).toBeVisible();
	await search.fill("Zulu");
	await expect(zulu).not.toBeChecked();
	await expect(dock).toHaveCount(0);
	await select.press("Space");
	await expect(zulu).toBeChecked();
	await expect(dock.getByText("1 selected", { exact: true })).toBeVisible();
	await search.fill("");
	await expect(dock).toHaveCount(0);
	await expect(zulu).toBeEnabled();
	await zulu.press("Space");
	await expect(zulu).toBeChecked();

	await page.getByRole("button", { name: "Sort resumes, Last edited" }).press("Enter");
	await page.getByRole("menuitemradio", { name: "Title A–Z" }).press("Enter");
	await expect(zulu).toHaveCount(0);
	await expect(dock.getByText("1 outside this view", { exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Show more resumes" }).press("Enter");
	await expect(page.getByRole("checkbox", { name: "Select Sample resume" })).toBeFocused();
	await expect(zulu).toBeChecked();
	const matchingTitle = page.getByRole("checkbox", { name: "Select Role 01", exact: true });
	await expect(matchingTitle).toHaveCount(2);
	const checkedId = (await matchingTitle.first().getAttribute("id"))
		?.replace("library-resume-", "")
		.replace(/-select$/u, "");
	await matchingTitle.first().press("Space");
	await expect(matchingTitle.last()).not.toBeChecked();

	await deleteSelected.press("Enter");
	const dialog = page.getByRole("alertdialog", { name: "Delete 2 resumes?" });
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
	await expect(
		dialog.getByRole("list", { name: "Resumes to delete" }).getByRole("listitem"),
	).toHaveText(["Role 01", "Zulu"]);
	await page.keyboard.press("Escape");
	await expect(deleteSelected).toBeFocused();
	await expect(zulu).toBeChecked();
	await expect(matchingTitle.first()).toBeChecked();

	await deleteSelected.press("Enter");
	await dialog.getByRole("button", { name: "Delete 2 resumes" }).press("Enter");
	await expect(page.getByRole("status").filter({ hasText: "2 resumes deleted." })).toBeVisible();
	await expect(select).toBeFocused();
	await expect(dock).toHaveCount(0);
	const rows = page.getByRole("list", { name: "Saved resumes" }).getByRole("link");
	await expect(rows).toHaveCount(60);
	await expect(rows.filter({ hasText: "Role 01" })).toHaveCount(1);
	await expect(rows.filter({ hasText: "Zulu" })).toHaveCount(0);
	const saved = await exportBackup(page, "Export all");
	expect(saved.resumes.map(({ id }) => id).sort()).toEqual(
		[sample, ...fixture]
			.filter(({ id, title }) => id !== checkedId && title !== "Zulu")
			.map(({ id }) => id)
			.sort(),
	);
});

test.describe("Library selection on a touch viewport", () => {
	test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 720 } });

	test("retries after a failed batch and preserves another tab’s draft when deleting the final resumes", async ({
		page,
		context,
	}) => {
		await page.goto("/");
		const library = page.getByRole("link", { name: "Library", exact: true });
		await expect(library).toBeVisible();
		const sampleUrl = page.url();
		await library.tap();
		await page.getByRole("button", { name: "New resume" }).tap();
		await page
			.getByRole("dialog", { name: "New resume" })
			.getByRole("button", { name: "Original", exact: true })
			.tap();
		await library.tap();
		const sampleControl = page.locator("label").filter({
			has: page.getByRole("checkbox", { name: "Select Sample resume", exact: true }),
		});
		const documentIcon = page
			.getByRole("listitem")
			.filter({ has: sampleControl })
			.locator(".library-row-document");
		await expect(sampleControl).toHaveCSS("opacity", "1");
		await expect(documentIcon).toBeVisible();
		await page.setViewportSize({ width: 820, height: 900 });
		await expect(sampleControl).toHaveCSS("opacity", "1");
		await expect(documentIcon).toBeVisible();
		await expect(sampleControl).toHaveCSS("pointer-events", "auto");
		await page.setViewportSize({ width: 320, height: 720 });

		const editor = await context.newPage();
		await editor.goto(sampleUrl);
		const name = editor.getByRole("textbox", { name: "Full name" });
		await expect(name).toBeVisible();
		await page.bringToFront();
		await editor.clock.install();
		await editor.clock.pauseAt(new Date(Date.now() + 1_000));
		await name.fill("Draft from the other tab");

		await page.getByText("Select all", { exact: true }).tap();
		const checkedRows = page
			.getByRole("list", { name: "Saved resumes" })
			.getByRole("checkbox", { checked: true });
		await expect(checkedRows).toHaveCount(2);
		await expect(page.getByRole("group", { name: "Selected resumes" })).toBeInViewport({
			ratio: 1,
		});
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

		await page.evaluate(() => {
			const remove = IDBObjectStore.prototype.delete;
			IDBObjectStore.prototype.delete = function (key) {
				if (this.name === "resumeSummaries") {
					IDBObjectStore.prototype.delete = remove;
					throw new DOMException("Test storage failure", "UnknownError");
				}
				return remove.call(this, key);
			};
		});
		await page.getByRole("button", { name: "Delete selected resumes" }).tap();
		const dialog = page.getByRole("alertdialog", { name: "Delete 2 resumes?" });
		const confirm = dialog.getByRole("button", { name: "Delete 2 resumes", exact: true });
		await confirm.tap();
		await expect(dialog.getByText(/Test storage failure/)).toBeVisible();
		await dialog.getByRole("button", { name: "Cancel" }).tap();
		await expect(checkedRows).toHaveCount(2);
		await page.getByRole("button", { name: "Delete selected resumes" }).tap();
		await confirm.tap();
		await expect(page.getByRole("status").filter({ hasText: "2 resumes deleted." })).toBeVisible();

		// The clock applies to both tabs. Advance it for live updates, focus restoration, and autosave.
		await editor.clock.runFor(500);
		await editor.clock.resume();
		await expect(page.getByRole("heading", { name: "No resumes yet" })).toBeVisible();
		await expect(page.getByRole("heading", { name: "Library" })).toBeFocused();
		const newResume = page.getByRole("button", { name: "New resume", exact: true });
		await newResume.click();
		const starterPicker = page.getByRole("dialog", { name: "New resume", exact: true });
		await expect(
			starterPicker.getByRole("button", { name: "Try a sample", exact: true }),
		).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(newResume).toBeFocused();
		await expect(editor.getByText("Changes are unsaved", { exact: true })).toBeVisible();
		await expect(name).toHaveValue("Draft from the other tab");
		const draft = await exportBackup(editor, "Export draft");
		expect(draft.resumes[0].basics.fullName).toBe("Draft from the other tab");
		await editor.getByRole("button", { name: /^Resume switcher/ }).tap();
		await expect(editor.getByRole("menuitemradio", { name: "Untitled resume" })).toHaveCount(0);
		await expect(editor.getByRole("menuitemradio", { name: "Sample resume" })).toHaveCount(0);

		await page.reload();
		await expect(page.getByRole("heading", { name: "No resumes yet" })).toBeVisible();
	});
});
