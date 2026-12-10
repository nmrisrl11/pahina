import { expect, type Page, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { createBlankResume } from "../../src/data/sample-resume";
import type { ResumeDocument } from "../../src/schemas/resume-schema";

function role(id: string, title: string, bulletCount: number) {
	return {
		id,
		visible: true,
		role: title,
		company: "",
		employmentType: "",
		location: "",
		startDate: "",
		endDate: "",
		bullets: Array.from({ length: bulletCount }, (_, index) => ({
			id: `${id}-bullet-${index}`,
			visible: true,
			text: `Project note ${index + 1}: Improved the accessibility of application forms.`,
		})),
	};
}

async function openResume(page: Page, resume: ResumeDocument) {
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("button", { name: "Backup", exact: true }).click();
	await page.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
	await page.locator('input[type="file"]').setInputFiles({
		name: "pagination-fixture.json",
		mimeType: "application/json",
		buffer: Buffer.from(JSON.stringify(resume)),
	});
	await page.getByRole("button", { name: "Merge resumes" }).click();
	await page.getByRole("link", { name: /^Pagination fixture/ }).click();
}

async function openExport(page: Page, item: string) {
	await page.getByRole("button", { name: "Export", exact: true }).click();
	await page.getByRole("menuitem", { name: item, exact: true }).click();
}

async function printPdf(page: Page, path: string, expectedStart?: string) {
	await page.evaluate(() => {
		window.print = () => {
			document.documentElement.dataset.printReady = "true";
		};
	});
	await openExport(page, "Print / save as PDF");
	await expect(page.locator("html")).toHaveAttribute("data-print-ready", "true");
	const forced = page.locator("[data-resume-print-break]");
	if (expectedStart) {
		await expect(forced).toHaveCount(1);
		await expect(forced.locator("h2, h3").first()).toHaveText(expectedStart);
	} else {
		await expect(forced).toHaveCount(0);
	}
	try {
		await page.pdf({ path, preferCSSPageSize: true });
	} finally {
		await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
	}
}

for (const paperSize of ["a4", "letter"] as const) {
	for (const boundary of ["section", "role"] as const) {
		test(`starts page two at the expected ${boundary} on ${paperSize}`, async ({
			page,
		}, testInfo) => {
			await page.setViewportSize({ width: 1440, height: 900 });
			const resume = createBlankResume("Pagination fixture");
			resume.basics.fullName = "Mara Reyes";
			resume.appearance.paperSize = paperSize;
			const expectedStart = boundary === "section" ? "Work Experience" : "Second role";
			if (boundary === "section") {
				resume.summary = Array(38)
					.fill("Designed accessible forms and reviewed usability findings.")
					.join("\n");
				resume.experience = [role("first", "First role", 16)];
			} else {
				resume.experience = [role("first", "First role", 29), role("second", "Second role", 25)];
			}
			await openResume(page, resume);

			const preview = page.getByRole("region", { name: "Scrollable resume preview" });
			const frames = preview.locator(".resume-preview-page");
			const heading = preview.getByRole("heading", { name: expectedStart, exact: true });
			await expect(frames).toHaveCount(2);
			const sheet = preview.getByRole("article", { name: "Resume sheet" });
			await expect(sheet).toHaveCount(1);
			await expect(sheet).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
			await expect(frames.first()).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
			await expect(preview.getByText("Page 2", { exact: true })).toBeVisible();
			const expectTopMargin = async () => {
				const firstPage = (await frames.first().boundingBox())!;
				const secondPage = (await frames.nth(1).boundingBox())!;
				const block = (await heading.boundingBox())!;
				const scale = secondPage.width / (paperSize === "a4" ? (210 * 96) / 25.4 : 8.5 * 96);
				expect(secondPage.y - (firstPage.y + firstPage.height)).toBeGreaterThan(20);
				expect(block.y - secondPage.y).toBeCloseTo(((15 * 96) / 25.4) * scale, 0);
			};
			await expectTopMargin();
			await page.getByRole("radio", { name: "75%", exact: true }).click();
			await expect(frames).toHaveCount(2);
			await expectTopMargin();
			await heading.scrollIntoViewIfNeeded();
			await expect(heading).toBeInViewport();
			await page.getByRole("radio", { name: "100%", exact: true }).click();
			await expectTopMargin();
			await page.getByRole("radio", { name: "Fit", exact: true }).click();

			// A phone can export while the preview is hidden in the Edit tab.
			if (paperSize === "letter" && boundary === "role") {
				await page.setViewportSize({ width: 390, height: 844 });
				await page.getByRole("tab", { name: "Edit" }).click();
				await expect(preview).toBeHidden();
			}
			const downloading = page.waitForEvent("download");
			await openExport(page, "Download PDF");
			await (await downloading).saveAs(testInfo.outputPath("direct.pdf"));
			await printPdf(page, testInfo.outputPath("print.pdf"), expectedStart);

			if (paperSize === "a4" && boundary === "section") {
				await page.getByRole("button", { name: "Summary", exact: true }).click();
				await page.getByRole("textbox", { name: "Professional summary" }).fill("Product designer.");
				await expect(frames).toHaveCount(1);
				await expect(heading).toHaveCSS("translate", "none");
			}
		});
	}
}

for (const paperSize of ["a4", "letter"] as const) {
	test(`prints and exports the Classic template on ${paperSize}`, async ({ page }, testInfo) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		const resume = createBlankResume("Pagination fixture");
		resume.basics.fullName = "Mara Reyes";
		resume.basics.headline = "Product Designer";
		resume.basics.email = "mara@example.com";
		resume.basics.links = [
			{ id: "portfolio", label: "Portfolio", url: "https://example.com/mara", visible: true },
		];
		resume.appearance.paperSize = paperSize;
		const pageTwo = paperSize === "a4" ? "Work Experience" : "Second role";
		if (paperSize === "a4") {
			resume.summary = Array(38)
				.fill("Designed accessible forms and reviewed usability findings.")
				.join("\n");
			resume.experience = [role("first", "First role", 16)];
		} else {
			resume.experience = [role("first", "First role", 29), role("second", "Second role", 25)];
		}
		await openResume(page, resume);
		const preview = page.getByRole("region", { name: "Scrollable resume preview" });
		const sheet = preview.getByRole("article", { name: "Resume sheet" });
		await page.getByRole("button", { name: "Layout", exact: true }).click();
		const styles = page.getByRole("group", { name: "Page style", exact: true });
		await expect(page.getByRole("radio", { name: "Original", exact: true })).toBeChecked();
		await styles.getByRole("radio", { name: "Classic", exact: true }).click();
		await page.keyboard.press("Escape");
		await expect(sheet).toHaveAttribute("data-sheet-template", "classic");
		await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
		await page.reload();
		await expect(sheet).toHaveAttribute("data-sheet-template", "classic");
		await expect(sheet.locator("header")).toHaveCSS("text-align", "center");
		await expect(sheet.getByRole("link", { name: "Portfolio" })).toHaveAttribute(
			"href",
			"https://example.com/mara",
		);
		const frames = preview.locator(".resume-preview-page");
		await expect(frames).toHaveCount(2);
		const start = sheet.getByRole("heading", { name: pageTwo, exact: true });
		await expect
			.poll(async () => {
				const secondPage = (await frames.nth(1).boundingBox())!;
				const heading = (await start.boundingBox())!;
				const scale = secondPage.width / (paperSize === "a4" ? (210 * 96) / 25.4 : 8.5 * 96);
				return Math.abs((heading.y - secondPage.y) / scale - (15 * 96) / 25.4);
			})
			.toBeLessThan(1);

		const downloading = page.waitForEvent("download");
		await openExport(page, "Download PDF");
		await (await downloading).saveAs(testInfo.outputPath("classic-direct.pdf"));
		await printPdf(page, testInfo.outputPath("classic-print.pdf"), pageTwo);

		if (paperSize === "a4") {
			const downloadingWord = page.waitForEvent("download");
			await openExport(page, "Word (.docx)");
			const word = await JSZip.loadAsync(await readFile(await (await downloadingWord).path()));
			const document = await word.file("word/document.xml")!.async("string");
			const wordStyles = await word.file("word/styles.xml")!.async("string");
			const relationships = await word.file("word/_rels/document.xml.rels")!.async("string");
			expect(document).toMatch(/w:jc w:val="center"/u);
			expect(document).toMatch(/Mara Reyes[\s\S]*Summary[\s\S]*Work Experience/u);
			expect(wordStyles).toContain('w:color="52525B"');
			expect(relationships).toContain("https://example.com/mara");

			await page.getByRole("button", { name: "Layout", exact: true }).click();
			await styles.getByRole("radio", { name: "Original", exact: true }).click();
			await expect(sheet).not.toHaveAttribute("data-sheet-template");
		}
	});
}

test("keeps a continuous, printable preview when an entry has to split", async ({
	page,
}, testInfo) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	const resume = createBlankResume("Pagination fixture");
	resume.basics.fullName = "Mara Reyes";
	resume.experience = [role("first", "Long role", 100)];
	await openResume(page, resume);

	const preview = page.getByRole("region", { name: "Scrollable resume preview" });
	await expect(preview.locator(".resume-page-guide-label").first()).toHaveText("Page 2");
	await expect(preview.locator(".resume-preview-page")).toHaveCount(0);
	await expect(page.getByText("Long content may split differently in print.")).toBeVisible();
	await expect(preview.getByText(/^Project note 100:/)).toBeAttached();
	await openExport(page, "Download PDF");
	await expect(
		page.getByText("Download PDF couldn’t match the preview page breaks.", { exact: false }),
	).toBeVisible();
	await printPdf(page, testInfo.outputPath("oversized-print.pdf"));
});

test("uses the original PDF renderer when the compressed download is unavailable", async ({
	page,
}) => {
	await page.route("**/assets/forme.wasm-*.brotli", (route) => route.fulfill({ status: 404 }));
	await page.goto("/");
	const original = page.waitForResponse(/\/assets\/forme_bg-.*\.wasm$/u);
	const download = page.waitForEvent("download");
	await page.getByRole("button", { name: "Export", exact: true }).click();
	await page.getByRole("menuitem", { name: "Download PDF", exact: true }).click();
	expect((await original).ok()).toBe(true);
	expect((await download).suggestedFilename()).toMatch(/\.pdf$/u);
});
