import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { BackupEnvelope } from "../../src/schemas/backup-schema";

async function downloadFrom(page: Page, menu: string, item: string) {
	await page.getByRole("button", { name: menu, exact: true }).click();
	const [download] = await Promise.all([
		page.waitForEvent("download"),
		page.getByRole("menuitem", { name: item, exact: true }).click(),
	]);
	return download;
}

test("reorders core and optional sections, preserves editor state, and exports the new order", async ({
	page,
	browser,
	baseURL,
}) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto("/");
	const sheet = page.getByRole("article", { name: "Resume sheet" });
	const headings = sheet.getByRole("heading", { level: 2 });
	await expect(headings).toHaveText(["Summary", "Work Experience", "Skills", "Education"]);
	await page.getByRole("button", { name: "Add section", exact: true }).click();
	await page.getByRole("menuitem", { name: "Projects", exact: true }).click();
	await page.getByRole("button", { name: "Add project", exact: true }).click();
	await page
		.getByRole("textbox", { name: "Project name", exact: true })
		.fill("Independent project");
	await expect(headings.last()).toHaveText("Projects");

	await expect(page.getByRole("heading", { name: "Sections", exact: true })).toBeVisible();
	await page.getByRole("button", { name: "Reorder sections", exact: true }).click();
	await expect(page.getByRole("heading", { name: "Section order", exact: true })).toBeVisible();
	await expect(page.getByText("Drag a grip or use the arrows.", { exact: false })).toBeVisible();
	const list = page.getByRole("list", { name: "Section order", exact: true });
	await expect(list.getByRole("listitem")).toHaveCount(5);
	await expect(page.getByText("Fixed first", { exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: "Reorder Header & Contact" })).toHaveCount(0);

	const grip = list.getByRole("button", { name: "Reorder Education", exact: true });
	const dragStatus = page
		.locator('[id^="DndLiveRegion"]')
		.filter({ hasText: /Position|Picked up|cancelled/ });
	await grip.press("Space");
	await expect(grip).toHaveAttribute("aria-pressed", "true");
	await grip.press("ArrowUp");
	await expect(dragStatus).toHaveText("Position 3 of 5.");
	await expect(headings).toHaveText([
		"Summary",
		"Work Experience",
		"Skills",
		"Education",
		"Projects",
	]);
	await grip.press("Escape");
	await expect(dragStatus).toHaveText("Reordering cancelled.");
	await expect(headings).toHaveText([
		"Summary",
		"Work Experience",
		"Skills",
		"Education",
		"Projects",
	]);

	const moveEducation = list.getByRole("button", { name: "Move Education up" });
	await moveEducation.press("Enter");
	await expect(moveEducation).toBeFocused();
	await grip.press("Space");
	await expect(grip).toHaveAttribute("aria-pressed", "true");
	await grip.press("ArrowUp");
	await expect(dragStatus).toHaveText("Position 2 of 5.");
	await grip.press("Space");
	await expect(headings).toHaveText([
		"Summary",
		"Education",
		"Work Experience",
		"Skills",
		"Projects",
	]);

	const projectGrip = list.getByRole("button", { name: "Reorder Projects", exact: true });
	const project = (await projectGrip.boundingBox())!;
	const skills = (await list
		.getByRole("button", { name: "Reorder Skills", exact: true })
		.boundingBox())!;
	const x = project.x + project.width / 2;
	const y = project.y + project.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x, y - 10);
	await expect(projectGrip).toHaveAttribute("aria-pressed", "true");
	await page.mouse.move(x, skills.y + skills.height / 2);
	await expect(dragStatus).toHaveText("Position 4 of 5.");
	await page.mouse.up();
	const expected = ["Summary", "Education", "Work Experience", "Projects", "Skills"];
	await expect(headings).toHaveText(expected);
	await expect(projectGrip).not.toHaveAttribute("aria-pressed", "true");
	await page.keyboard.press("Control+z");
	await expect(headings).toHaveText([
		"Summary",
		"Education",
		"Work Experience",
		"Skills",
		"Projects",
	]);
	await page.keyboard.press("Control+y");
	await expect(headings).toHaveText(expected);
	await page.getByRole("button", { name: "Done reordering", exact: true }).click();
	await expect(page.getByRole("textbox", { name: "Project name", exact: true })).toHaveValue(
		"Independent project",
	);
	const editorHeadings = page
		.getByRole("region", { name: "Scrollable resume editor" })
		.getByRole("button", {
			name: /^(Header & Contact|Summary|Education|Work Experience|Projects|Skills)$/,
		});
	await expect(editorHeadings).toHaveText(["Header & Contact", ...expected]);

	await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
	await page.reload();
	await expect(headings).toHaveText(expected);

	const textFile = await downloadFrom(page, "Export", "Plain text (.txt)");
	const text = await readFile(await textFile.path(), "utf8");
	expect(text.split(/\r?\n/u).filter((line) => expected.includes(line))).toEqual(expected);
	const markdownFile = await downloadFrom(page, "Export", "Markdown (.md)");
	expect(markdownFile.suggestedFilename()).toMatch(/\.md$/u);
	const markdown = await readFile(await markdownFile.path(), "utf8");
	expect(markdown.split("\n").filter((line) => line.startsWith("## "))).toEqual(
		expected.map((heading) => `## ${heading}`),
	);

	await page.evaluate(() => {
		window.print = () => {
			const headings = [...document.querySelectorAll("[data-resume-sheet] h2")];
			document.documentElement.dataset.printHeadings = headings
				.map(({ textContent }) => textContent)
				.join("|");
			window.dispatchEvent(new Event("afterprint"));
		};
	});
	await page.getByRole("button", { name: "Export", exact: true }).click();
	await page.getByRole("menuitem", { name: "Print / save as PDF", exact: true }).click();
	await expect(page.locator("html")).toHaveAttribute("data-print-headings", expected.join("|"));

	const backup = await downloadFrom(page, "Backup", "Export JSON");
	const json = await readFile(await backup.path());
	const envelope = JSON.parse(json.toString()) as BackupEnvelope;
	expect(envelope.resumes[0].sectionOrder.map(({ title }) => title)).toEqual(expected);
	const restoredContext = await browser.newContext({
		baseURL,
		viewport: { width: 1280, height: 900 },
	});
	try {
		const restored = await restoredContext.newPage();
		await restored.goto("/");
		await restored.getByRole("link", { name: "Library", exact: true }).click();
		await restored.getByRole("button", { name: "Backup", exact: true }).click();
		await restored.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
		await restored.locator('input[type="file"]').setInputFiles({
			name: "reordered.json",
			mimeType: "application/json",
			buffer: json,
		});
		await restored.getByRole("button", { name: "Merge resumes", exact: true }).click();
		await restored
			.getByRole("list", { name: "Saved resumes" })
			.getByRole("listitem")
			.filter({ hasNot: restored.getByText("Sample", { exact: true }) })
			.getByRole("link")
			.click();
		await expect(
			restored.getByRole("article", { name: "Resume sheet" }).getByRole("heading", { level: 2 }),
		).toHaveText(expected);
	} finally {
		await restoredContext.close();
	}
});

test.describe("section reordering on touch", () => {
	test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

	test("reorders a hidden section and restores it to its new position", async ({
		page,
		context,
		browserName,
	}) => {
		await page.goto("/");
		await page.getByRole("button", { name: "Hide Skills", exact: true }).tap();
		await page.getByRole("button", { name: "Reorder sections", exact: true }).tap();
		const list = page.getByRole("list", { name: "Section order", exact: true });
		const skills = list.getByRole("button", { name: "Reorder Skills", exact: true });
		const experience = list.getByRole("button", { name: "Reorder Work Experience", exact: true });
		await expect(list.getByText("Hidden", { exact: true })).toBeVisible();
		if (browserName === "chromium") {
			const from = (await skills.boundingBox())!;
			const to = (await experience.boundingBox())!;
			const x = from.x + from.width / 2;
			const y = from.y + from.height / 2;
			const touch = await context.newCDPSession(page);
			await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
			await touch.send("Input.dispatchTouchEvent", {
				type: "touchMove",
				touchPoints: [{ x, y: y - 12 }],
			});
			await expect(skills).toHaveAttribute("aria-pressed", "true");
			await touch.send("Input.dispatchTouchEvent", {
				type: "touchMove",
				touchPoints: [{ x, y: to.y + to.height / 2 }],
			});
			await expect.poll(async () => (await skills.boundingBox())!.y).toBeLessThan(from.y - 20);
			await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
		} else {
			await list.getByRole("button", { name: "Move Skills up", exact: true }).tap();
		}
		await expect(list.getByRole("button", { name: /^Reorder / }).nth(1)).toHaveAccessibleName(
			"Reorder Skills",
		);
		await page.getByRole("tab", { name: "Preview", exact: true }).tap();
		const headings = page
			.getByRole("article", { name: "Resume sheet" })
			.getByRole("heading", { level: 2 });
		await expect(headings).toHaveText(["Summary", "Work Experience", "Education"]);
		await page.getByRole("tab", { name: "Edit", exact: true }).tap();
		await page.getByRole("button", { name: "Done reordering", exact: true }).tap();
		await page.getByRole("button", { name: "Show Skills", exact: true }).tap();
		await page.getByRole("tab", { name: "Preview", exact: true }).tap();
		await expect(headings).toHaveText(["Summary", "Skills", "Work Experience", "Education"]);
	});
});
