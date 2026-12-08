import { expect, test } from "@playwright/test";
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
