import { expect, test } from "@playwright/test";

test.describe("first visit on mobile", () => {
	test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

	test("opens a sample and returns to the library on later visits", async ({ page }) => {
		await page.goto("/");
		await expect(page).toHaveURL(/\/#\/resume\/[\da-f-]+$/);
		const resumeUrl = page.url();
		await expect(page.getByRole("note")).toContainText("viewing a sample resume");
		const fullName = page.getByRole("textbox", { name: "Full name" });
		const name = await fullName.inputValue();
		await page.getByRole("tab", { name: "Preview" }).click();
		await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();

		await page.getByRole("tab", { name: "Edit" }).click();
		await fullName.fill("Edited sample");
		const library = page.getByRole("link", { name: "Library", exact: true });
		await expect(library).toHaveAttribute("href", "/");
		await library.click();
		await expect(page).toHaveURL("/");
		const resumes = page.getByRole("list", { name: "Saved resumes" });
		await expect(resumes.getByRole("link")).toHaveCount(1);
		await expect(resumes.getByRole("link")).toBeFocused();

		await page.reload();
		await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
		await expect(resumes.getByRole("link")).toHaveAttribute("href", new URL(resumeUrl).hash);
		await resumes.getByRole("link").click();
		await expect(fullName).toHaveValue("Edited sample");
	});
});

test("keeps the normal Tab order on direct resume visits and reloads", async ({
	page,
	context,
}) => {
	await page.goto("/");
	const title = page.locator("#resume-heading");
	await expect(title).toBeVisible();
	const resumeUrl = page.url();
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("list", { name: "Saved resumes" }).getByRole("link").press("Enter");
	await expect(title).toBeFocused();

	await page.reload();
	await expect(title).toBeVisible();
	await page.keyboard.press("Tab");
	await expect(page.getByRole("link", { name: "Skip to workspace" })).toBeFocused();

	await page.getByRole("link", { name: "Library", exact: true }).press("Enter");
	await expect(page).toHaveURL("/");
	await page.evaluate(() => history.back());
	await expect(title).toBeFocused();

	const direct = await context.newPage();
	await direct.goto(resumeUrl);
	await expect(direct.locator("#resume-heading")).toBeVisible();
	await direct.keyboard.press("Tab");
	await expect(direct.getByRole("link", { name: "Skip to workspace" })).toBeFocused();
});

test("returns from a missing resume to the canonical Library address", async ({ page }) => {
	await page.goto("/#/resume/12345678-1234-4234-8234-123456789abc");
	await expect(page.getByRole("heading", { name: "Resume not found" })).toBeVisible();
	const library = page.getByRole("link", { name: "Library", exact: true });
	await expect(library).toHaveAttribute("href", "/");
	await library.click();
	await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
	await expect(page).toHaveURL("/");
});

test("keeps the editor open when Back would leave an unsaved draft", async ({ page }) => {
	await page.addInitScript(() => {
		let failSaves = false;
		window.addEventListener("simulate-save-failure", () => {
			failSaves = true;
		});
		window.addEventListener("restore-saving", () => {
			failSaves = false;
		});
		const originalPut = IDBObjectStore.prototype.put;
		IDBObjectStore.prototype.put = function (
			this: IDBObjectStore,
			...args: Parameters<IDBObjectStore["put"]>
		) {
			if (this.name === "resumes" && failSaves) {
				throw new DOMException("Simulated quota failure", "QuotaExceededError");
			}
			return originalPut.apply(this, args);
		};
	});
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	const sample = page.getByRole("list", { name: "Saved resumes" }).getByRole("link");
	await sample.click();
	const name = page.getByRole("textbox", { name: "Full name" });
	await expect(name).toBeVisible();
	const resumeUrl = page.url();
	await page.evaluate(() => window.dispatchEvent(new Event("simulate-save-failure")));
	await name.fill("Unsaved example");
	await page.evaluate(() => history.back());

	await expect(page.getByText("Changes are unsaved")).toBeVisible();
	await expect(page).toHaveURL(resumeUrl);
	await expect(name).toHaveValue("Unsaved example");
	await expect(page.getByRole("button", { name: "Export draft" })).toBeEnabled();

	await page.evaluate(() => window.dispatchEvent(new Event("restore-saving")));
	await page.evaluate(() => history.back());
	await expect(page).toHaveURL("/");
	await expect(sample).toBeFocused();
	await page.reload();
	await sample.click();
	await expect(name).toHaveValue("Unsaved example");
});

test("restores keyboard focus after dismissing library dialogs", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	const actions = page.getByRole("button", { name: /^Actions for / });
	await actions.press("Enter");
	await page.getByRole("menuitem", { name: "Rename" }).press("Enter");
	const rename = page.getByRole("dialog", { name: "Rename resume" });
	await expect(rename.getByRole("textbox", { name: "Resume title" })).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(rename).toBeHidden();
	await expect(actions).toBeFocused();

	const backup = page.getByRole("button", { name: "Backup" });
	await backup.press("Enter");
	await page.getByRole("menuitem", { name: "Import JSON" }).press("Enter");
	const importDialog = page.getByRole("dialog", { name: "Import JSON" });
	await expect(importDialog).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(importDialog).toBeHidden();
	await expect(backup).toBeFocused();
});
