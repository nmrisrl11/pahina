import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { createBlankResume } from "../../src/data/sample-resume";

test("shows a compact import error and lets the same backup filename be chosen again", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("button", { name: "Backup", exact: true }).press("Enter");
	await page.getByRole("menuitem", { name: "Import JSON", exact: true }).press("Enter");
	const dialog = page.getByRole("dialog", { name: "Import JSON" });
	const choose = dialog.getByRole("button", { name: "Choose backup file" });
	const merge = dialog.getByRole("button", { name: "Merge resumes" });
	await expect(choose).toBeFocused();
	await expect(merge).toHaveCount(0);

	const chooserOpened = page.waitForEvent("filechooser");
	await choose.press("Enter");
	const chooser = await chooserOpened;
	const backup = (contents: string) => ({
		name: "draft.json",
		mimeType: "application/json",
		buffer: Buffer.from(contents),
	});
	await chooser.setFiles(backup("{"));
	const alert = dialog.getByRole("alert");
	await expect(alert).toContainText("The file contains invalid JSON.");

	const input = dialog.locator('input[type="file"]');
	await input.setInputFiles(backup("{}"));
	await expect(alert).toContainText("Couldn’t open this backup");
	await expect(dialog.getByText(/basics ·/)).toBeHidden();
	await dialog.getByText("Technical details", { exact: true }).press("Enter");
	await expect(dialog.getByText(/basics ·/)).toBeVisible();
	await expect(merge).toHaveCount(0);

	await input.setInputFiles(backup(JSON.stringify(createBlankResume("Recovered draft"))));
	await expect(alert).toHaveCount(0);
	await expect(dialog.getByRole("status")).toHaveText("1 resume ready to import.");
	const replace = dialog.getByRole("button", { name: "Replace workspace…" });
	await replace.click();
	await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).press("Enter");
	await expect(replace).toBeFocused();
	await merge.click();
	await expect(dialog).toBeHidden();
	await expect(page.locator(".workspace-toast").getByRole("status")).toHaveText(
		"1 resume imported.",
	);
});

test("backs up snapshots and restores them with the right resumes on merge and replace", async ({
	page,
	browser,
	baseURL,
}) => {
	async function backupFromMenu(target: Page, label: "Export JSON" | "Export all") {
		await target.getByRole("button", { name: "Backup", exact: true }).click();
		const downloaded = target.waitForEvent("download");
		await target.getByRole("menuitem", { name: label, exact: true }).click();
		return readFile(await (await downloaded).path());
	}

	async function openSnapshots(target: Page) {
		await target.getByRole("button", { name: /^Resume switcher:/u }).click();
		await target.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
		return target.getByRole("dialog", { name: "Resume snapshots" });
	}

	await page.goto("/");
	await page.getByRole("textbox", { name: "Full name" }).fill("Before the edit");
	const snapshots = await openSnapshots(page);
	await snapshots.getByRole("textbox", { name: "Snapshot name" }).fill("Before tailoring");
	await snapshots.getByRole("button", { name: "Save snapshot" }).click();
	await expect(snapshots.getByText("Snapshot saved")).toBeVisible();
	await page.keyboard.press("Escape");
	await page.getByRole("textbox", { name: "Full name" }).fill("Current candidate");

	const activeBackup = await backupFromMenu(page, "Export JSON");
	const active = JSON.parse(activeBackup.toString());
	expect(active).toMatchObject({
		exportVersion: 2,
		resumes: [{ basics: { fullName: "Current candidate" } }],
		snapshots: [{ name: "Before tailoring", resume: { basics: { fullName: "Before the edit" } } }],
	});

	await page.getByRole("link", { name: "Library", exact: true }).click();
	const fullBackup = await backupFromMenu(page, "Export all");
	const workspace = JSON.parse(fullBackup.toString());
	expect(workspace.resumes).toHaveLength(1);
	expect(workspace.snapshots).toEqual(active.snapshots);

	const context = await browser.newContext({ baseURL });
	try {
		const restored = await context.newPage();
		await restored.goto("/");
		await restored.getByRole("link", { name: "Library", exact: true }).click();

		async function openImport() {
			await restored.getByRole("button", { name: "Backup", exact: true }).click();
			await restored.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
			const dialog = restored.getByRole("dialog", { name: "Import JSON" });
			await dialog.locator('input[type="file"]').setInputFiles({
				name: "workspace.json",
				mimeType: "application/json",
				buffer: fullBackup,
			});
			await expect(dialog.getByRole("status")).toContainText("Includes 1 snapshot.");
			return dialog;
		}

		const replace = await openImport();
		await replace.getByRole("button", { name: "Replace workspace…" }).click();
		await restored.getByRole("button", { name: "Replace all resumes", exact: true }).click();
		await expect(replace).toBeHidden();
		await expect(restored.getByRole("link", { name: /^Sample resume Last edited/u })).toBeVisible();

		const merge = await openImport();
		await merge.getByRole("button", { name: "Merge resumes" }).click();
		await expect(merge).toBeHidden();
		await restored.reload();
		const importedCopy = restored.getByRole("link", { name: /^Sample resume \(Imported\)/u });
		await importedCopy.click();
		await expect(restored.getByRole("textbox", { name: "Full name" })).toHaveValue(
			"Current candidate",
		);
		const restoredSnapshots = await openSnapshots(restored);
		await restoredSnapshots.getByRole("button", { name: /^Before tailoring/u }).click();
		await expect(
			restored
				.getByRole("dialog", { name: "Before tailoring" })
				.getByRole("article")
				.getByRole("heading", { name: "Before the edit" }),
		).toBeVisible();
		await restored.keyboard.press("Escape");
		await restored.getByRole("link", { name: "Library", exact: true }).click();
		const merged = JSON.parse((await backupFromMenu(restored, "Export all")).toString());
		expect(merged.resumes).toHaveLength(2);
		expect(merged.snapshots).toHaveLength(2);
		expect(new Set(merged.snapshots.map(({ id }: { id: string }) => id)).size).toBe(2);
		expect(merged.snapshots.map(({ resumeId }: { resumeId: string }) => resumeId).sort()).toEqual(
			merged.resumes.map(({ id }: { id: string }) => id).sort(),
		);
	} finally {
		await context.close();
	}
});
