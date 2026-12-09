import { expect, test } from "@playwright/test";
import { createBlankResume } from "../../src/data/sample-resume";

test.use({ serviceWorkers: "allow" });

for (const width of [390, 1440]) {
	test(`saves, previews, and restores snapshots at ${width}px`, async ({ context, page }) => {
		await page.setViewportSize({ width, height: 844 });
		await page.goto("/");
		await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
		if (width === 390)
			await expect(page.getByText("Pahina is ready to use offline.")).toBeVisible();

		const switcher = page.getByRole("button", { name: /^Resume switcher:/u });
		const openSnapshots = async () => {
			await switcher.press("Enter");
			await page.getByRole("menuitem", { name: "Snapshots", exact: true }).press("Enter");
		};
		const fullName = page.getByRole("textbox", { name: "Full name" });
		await fullName.fill("Original Candidate");
		await openSnapshots();
		const dialog = page.getByRole("dialog");
		await expect(dialog.getByRole("heading", { name: "Resume snapshots" })).toBeFocused();
		await expect(dialog.getByText("No snapshots yet.")).toBeVisible();
		const name = dialog.getByRole("textbox", { name: "Snapshot name" });
		const save = dialog.getByRole("button", { name: "Save snapshot" });
		const [nameBounds, saveBounds] = await Promise.all([name.boundingBox(), save.boundingBox()]);
		expect(saveBounds!.x).toBeGreaterThan(nameBounds!.x + nameBounds!.width);
		expect(saveBounds!.y + saveBounds!.height / 2).toBeCloseTo(
			nameBounds!.y + nameBounds!.height / 2,
			0,
		);
		await expect(name).toHaveAccessibleDescription("3–80 characters");
		await save.click();
		await expect(dialog.getByRole("alert")).toHaveText("Enter a snapshot name.");
		await name.fill(" ab ");
		await name.press("Enter");
		await expect(dialog.getByRole("alert")).toHaveText("Use at least 3 characters.");
		await name.fill("a".repeat(81));
		await name.press("Enter");
		await expect(dialog.getByRole("alert")).toHaveText("Use 80 characters or fewer.");
		await name.fill("Before tailoring");
		await name.press("Enter");
		await expect(dialog.getByText("Snapshot saved")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(switcher).toBeFocused();

		await fullName.fill("Updated Candidate");
		await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
		if (width === 390) await context.setOffline(true);
		await page.reload();
		await expect(fullName).toHaveValue("Updated Candidate");
		await openSnapshots();
		const snapshot = dialog.getByRole("button", { name: /^Before tailoring/u });
		await snapshot.press("Enter");
		await expect(
			dialog.getByRole("heading", { name: "Before tailoring", exact: true }),
		).toBeFocused();
		await expect(
			dialog.getByRole("article").getByRole("heading", { name: "Original Candidate" }),
		).toBeVisible();
		await dialog.getByRole("button", { name: "All snapshots" }).press("Enter");
		await expect(snapshot).toBeFocused();
		await snapshot.press("Enter");
		await dialog.getByRole("button", { name: "Restore as copy" }).click();
		await expect(dialog).toBeHidden();
		await expect(fullName).toHaveValue("Updated Candidate");
		await page.getByRole("link", { name: "Library", exact: true }).click();
		const copy = page.getByRole("link", { name: /^Sample resume \(Before tailoring\)/u });
		await expect(copy).toBeVisible();
		await copy.click();
		await expect(fullName).toHaveValue("Original Candidate");
	});
}

for (const deleteOriginal of [false, true]) {
	const deletedResume = deleteOriginal ? "original resume" : "restored copy";
	test(`deleting the ${deletedResume} removes only its own snapshots`, async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();

		const switcher = page.getByRole("button", { name: /^Resume switcher:/u });
		const dialog = page.getByRole("dialog");
		const openSnapshots = async () => {
			await switcher.click();
			await page.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
		};
		const saveSnapshot = async (name: string) => {
			await dialog.getByRole("textbox", { name: "Snapshot name" }).fill(name);
			await dialog.getByRole("button", { name: "Save snapshot" }).click();
			await expect(
				dialog.getByRole("button", { name: new RegExp(`^${name} `, "u") }),
			).toBeVisible();
		};

		await openSnapshots();
		await saveSnapshot("Original version");
		await dialog.getByRole("button", { name: /^Original version /u }).click();
		await dialog.getByRole("button", { name: "Restore as copy" }).click();
		await expect(dialog).toBeHidden();
		await page.getByRole("link", { name: "Library", exact: true }).click();

		const original = page.getByRole("link", { name: /^Sample resume(?: Sample)? Last edited/u });
		const copy = page.getByRole("link", { name: /^Sample resume \(Original version\)/u });
		await copy.click();
		await openSnapshots();
		await expect(dialog.getByText("No snapshots yet.")).toBeVisible();
		await saveSnapshot("Copy version");
		await page.keyboard.press("Escape");
		await expect(dialog).toBeHidden();

		if (deleteOriginal) {
			await page.getByRole("link", { name: "Library", exact: true }).click();
			await expect(original).toBeVisible();
			await original.click();
		}
		await switcher.click();
		await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
		await page.getByRole("alertdialog").getByRole("button", { name: "Delete resume" }).click();

		await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
		await expect(deleteOriginal ? original : copy).toHaveCount(0);
		const survivingResume = deleteOriginal ? copy : original;
		await expect(survivingResume).toBeVisible();
		await survivingResume.click();
		await openSnapshots();
		const survivingSnapshot = deleteOriginal ? "Copy version" : "Original version";
		await expect(
			dialog.getByRole("button", { name: new RegExp(`^${survivingSnapshot} `, "u") }),
		).toBeVisible();
		const storedNames = await page.evaluate(async () => {
			const request = indexedDB.open("PahinaDatabase");
			const database = await new Promise<IDBDatabase>((resolve, reject) => {
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => reject(request.error);
			});
			try {
				const rows = database
					.transaction("resumeSnapshots")
					.objectStore("resumeSnapshots")
					.getAll();
				return await new Promise<string[]>((resolve, reject) => {
					rows.onsuccess = () => resolve(rows.result.map(({ name }: { name: string }) => name));
					rows.onerror = () => reject(rows.error);
				});
			} finally {
				database.close();
			}
		});
		expect(storedNames).toEqual([survivingSnapshot]);
	});
}

test("deletes one snapshot and preserves the resume, its other snapshots, and restored copies", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();

	const switcher = page.getByRole("button", { name: /^Resume switcher:/u });
	const history = page.getByRole("dialog");
	const openSnapshots = async () => {
		await switcher.click();
		await page.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
	};
	const saveSnapshot = async (name: string) => {
		await history.getByRole("textbox", { name: "Snapshot name" }).fill(name);
		await history.getByRole("button", { name: "Save snapshot" }).click();
		await expect(history.getByText("Snapshot saved", { exact: true })).toBeVisible();
	};
	await openSnapshots();
	await saveSnapshot("Keep this version");
	await saveSnapshot("Delete this version");
	const versionToDelete = history.getByRole("button", { name: /^Delete this version /u });
	await versionToDelete.click();
	await history.getByRole("button", { name: "Restore as copy" }).click();
	await expect(history).toBeHidden();

	await openSnapshots();
	await versionToDelete.click();
	const deleteButton = history.getByRole("button", { name: "Delete snapshot" });
	await deleteButton.click();
	const confirmation = page.getByRole("alertdialog", { name: "Delete snapshot?" });
	await expect(confirmation.getByText(/Delete this version/u)).toBeVisible();
	await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
	await confirmation.getByRole("button", { name: "Cancel" }).click();
	await expect(deleteButton).toBeFocused();
	await deleteButton.click();
	await confirmation.getByRole("button", { name: "Delete snapshot" }).click();
	await expect(history.getByRole("heading", { name: "Resume snapshots" })).toBeFocused();
	await expect(history.getByText("Snapshot deleted", { exact: true })).toBeVisible();
	await expect(versionToDelete).toHaveCount(0);
	await expect(history.getByRole("button", { name: /^Keep this version /u })).toBeVisible();

	await page.reload();
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
	await openSnapshots();
	await expect(history.getByRole("button", { name: /^Keep this version /u })).toBeVisible();
	await expect(versionToDelete).toHaveCount(0);
	await page.keyboard.press("Escape");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await expect(
		page.getByRole("link", { name: /^Sample resume \(Delete this version\)/u }),
	).toBeVisible();
});

test("compares the snapshot with current section and bullet edits", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
	const history = page.getByRole("dialog");
	const switcher = page.getByRole("button", { name: /^Resume switcher:/u });
	const openSnapshots = async () => {
		await switcher.press("Enter");
		await page.getByRole("menuitem", { name: "Snapshots", exact: true }).press("Enter");
	};
	const compare = history.getByRole("button", { name: "Compare with current resume", exact: true });
	const snapshot = history.getByRole("button", { name: /^Before edits /u });
	await openSnapshots();
	await history.getByRole("textbox", { name: "Snapshot name" }).fill("Before edits");
	await history.getByRole("button", { name: "Save snapshot" }).click();
	await snapshot.click();
	const actions = history.getByRole("group", { name: "Snapshot actions" });
	await expect(actions.getByRole("button")).toHaveText(["Delete", "Compare", "Restore as copy"]);
	await expect(actions.locator("svg")).toHaveCount(0);
	await expect(actions.getByRole("button", { name: "Delete snapshot" })).toHaveClass(
		/text-destructive/u,
	);
	await expect(compare).toHaveAttribute("data-variant", "ghost");
	await expect(actions.getByRole("button", { name: "Restore as copy" })).toHaveAttribute(
		"data-variant",
		"default",
	);
	await page.setViewportSize({ width: 320, height: 844 });
	const footerRows = await actions
		.getByRole("button")
		.evaluateAll(
			(buttons) => new Set(buttons.map((button) => button.getBoundingClientRect().top)).size,
		);
	expect(footerRows).toBe(1);
	await page.setViewportSize({ width: 390, height: 844 });
	await compare.click();
	await expect(history.getByRole("heading", { name: "Compare with current resume" })).toBeFocused();
	await history.getByRole("button", { name: "Content changes" }).click();
	await expect(history.getByText("No section or bullet changes.")).toBeVisible();
	await history.getByRole("button", { name: "Back to snapshot" }).press("Enter");
	await expect(compare).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(history).toBeHidden();

	await page.getByRole("button", { name: "Work Experience", exact: true }).click();
	const roles = page.getByRole("list", { name: "Role items" });
	await roles.locator("[data-editor-row-trigger]").first().click();
	const bullet = roles.getByRole("textbox", { name: "Bullet text" }).first();
	const originalText = await bullet.inputValue();
	await bullet.fill("Edited the first role bullet.");
	await page.getByRole("button", { name: "Add section", exact: true }).click();
	await page.getByRole("menuitem", { name: "Projects", exact: true }).click();

	await openSnapshots();
	await snapshot.click();
	await compare.click();
	await expect(history.getByRole("region", { name: "Snapshot", exact: true })).toBeVisible();
	await expect(history.getByRole("region", { name: "Current resume", exact: true })).toHaveCount(0);
	await history.getByRole("radio", { name: "After", exact: true }).click();
	const current = history.getByRole("region", { name: "Current resume", exact: true });
	await expect(current.getByText("Edited the first role bullet.", { exact: true })).toBeVisible();
	await expect(history.getByRole("region", { name: "Snapshot", exact: true })).toHaveCount(0);
	await history.getByRole("button", { name: "Content changes" }).click();
	const changes = history.getByRole("region", { name: "Section and bullet changes" });
	const projects = changes.getByRole("listitem").filter({
		has: page.getByRole("heading", { name: "Projects", exact: true }),
	});
	await expect(projects.getByText("Added", { exact: true })).toBeVisible();
	const bulletChanges = changes.getByRole("list", { name: "Bullet changes" });
	await expect(bulletChanges.getByText("Edited", { exact: true })).toBeVisible();
	await expect(
		bulletChanges.getByText("Edited the first role bullet.", { exact: true }),
	).toBeVisible();
	await expect(bulletChanges.locator("dd").first()).toContainText(
		originalText.replaceAll("**", ""),
	);
});

test("compares different paper sizes and page breaks with shared zoom and scrolling", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	const resume = createBlankResume("Comparison fixture");
	resume.basics.fullName = "Mara Reyes";
	resume.summary = Array(38)
		.fill("Designed accessible forms and reviewed usability findings.")
		.join("\n");
	resume.experience = [
		{
			id: "role",
			visible: true,
			role: "Developer",
			company: "",
			employmentType: "",
			location: "",
			startDate: "",
			endDate: "",
			bullets: Array.from({ length: 16 }, (_, index) => ({
				id: `bullet-${index}`,
				visible: true,
				text: `Project note ${index + 1}: Improved accessibility.`,
			})),
		},
	];

	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("button", { name: "Backup", exact: true }).click();
	await page.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
	await page.locator('input[type="file"]').setInputFiles({
		name: "comparison-fixture.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify(resume)),
	});
	await page.getByRole("button", { name: "Merge resumes" }).click();
	await page.getByRole("link", { name: /^Comparison fixture/u }).click();
	const history = page.getByRole("dialog");
	const openSnapshots = async () => {
		await page.getByRole("button", { name: /^Resume switcher:/u }).click();
		await page.getByRole("menuitem", { name: "Snapshots", exact: true }).click();
	};
	await openSnapshots();
	await history.getByRole("textbox", { name: "Snapshot name" }).fill("Original layout");
	await history.getByRole("button", { name: "Save snapshot" }).click();
	await expect(history.getByText("Snapshot saved", { exact: true })).toBeVisible();
	await page.keyboard.press("Escape");

	await page.getByRole("button", { name: "Summary", exact: true }).click();
	await page.getByRole("textbox", { name: "Professional summary" }).fill("Product developer.");
	await page.getByRole("button", { name: "Layout", exact: true }).click();
	await page.getByRole("radio", { name: "Letter", exact: true }).click();
	await page.keyboard.press("Escape");
	await openSnapshots();
	await history.getByRole("button", { name: /^Original layout /u }).click();
	await history.getByRole("button", { name: "Compare with current resume" }).click();

	const before = history.getByRole("region", { name: "Snapshot", exact: true });
	const after = history.getByRole("region", { name: "Current resume", exact: true });
	await expect(before.getByText("A4", { exact: true })).toBeVisible();
	await expect(after.getByText("Letter", { exact: true })).toBeVisible();
	await expect(before.locator(".resume-preview-page")).toHaveCount(2);
	await expect(after.locator(".resume-preview-page")).toHaveCount(1);
	await expect
		.poll(async () => {
			const [beforeBounds, afterBounds] = await Promise.all([
				before.boundingBox(),
				after.boundingBox(),
			]);
			return Math.abs(beforeBounds!.y - afterBounds!.y);
		})
		.toBeLessThan(0.5);
	expect((await after.boundingBox())!.x).toBeGreaterThan((await before.boundingBox())!.x);
	await expect(history.getByRole("radio", { name: "Before", exact: true })).toHaveCount(0);
	await history.getByRole("radio", { name: "75%", exact: true }).click();
	await expect(before.locator(".resume-preview-canvas")).toHaveCSS(
		"transform",
		"matrix(0.75, 0, 0, 0.75, 0, 0)",
	);
	await expect(after.locator(".resume-preview-canvas")).toHaveCSS(
		"transform",
		"matrix(0.75, 0, 0, 0.75, 0, 0)",
	);

	const beforeScroll = before.getByRole("region", { name: "Scrollable snapshot preview" });
	const afterScroll = after.getByRole("region", { name: "Scrollable current resume preview" });
	const scrollTop = () => afterScroll.evaluate((element) => element.scrollTop);
	await beforeScroll.evaluate((element) => {
		element.scrollTop = 40;
	});
	await expect.poll(scrollTop).toBe(40);
	const shorterEnd = await afterScroll.evaluate(
		(element) => element.scrollHeight - element.clientHeight,
	);
	const deeperOffset = shorterEnd + 150;
	await beforeScroll.evaluate((element, offset) => {
		element.scrollTop = offset;
	}, deeperOffset);
	await expect.poll(scrollTop).toBe(shorterEnd);
	// Let the shorter pane deliver its scroll event before checking the longer pane.
	await page.evaluate(
		() =>
			new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
			),
	);
	await expect.poll(() => beforeScroll.evaluate((element) => element.scrollTop)).toBe(deeperOffset);

	await afterScroll.evaluate((element) => {
		element.scrollTop = 25;
	});
	await expect.poll(() => beforeScroll.evaluate((element) => element.scrollTop)).toBe(25);

	await history.getByRole("radio", { name: "100%", exact: true }).click();
	await beforeScroll.evaluate((element) => {
		element.scrollLeft = 45;
	});
	await expect.poll(() => afterScroll.evaluate((element) => element.scrollLeft)).toBe(45);
	await history.getByRole("radio", { name: "75%", exact: true }).click();

	await page.setViewportSize({ width: 320, height: 740 });
	await expect(after).toHaveCount(0);
	await expect(before.locator(".resume-preview-page")).toHaveCount(2);
	await history.getByRole("radio", { name: "After", exact: true }).click();
	await expect(before).toHaveCount(0);
	await expect(after.locator(".resume-preview-page")).toHaveCount(1);
	await expect(history.getByRole("radio", { name: "75%", exact: true })).toHaveAttribute(
		"aria-checked",
		"true",
	);
});
