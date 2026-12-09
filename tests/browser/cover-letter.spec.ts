import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import JSZip from "jszip";

const letter = "Dear hiring team,\n\nI would like to apply for the role.\n\nBest regards,\nMara";

for (const paperSize of ["A4", "Letter"] as const) {
	test(`edits, saves, and prints a matching ${paperSize} cover letter`, async ({
		page,
	}, testInfo) => {
		const mobile = paperSize === "Letter";
		await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
		await page.goto("/");
		await page.getByRole("button", { name: "Layout", exact: true }).click();
		await page.getByRole("radio", { name: paperSize, exact: true }).click();
		await page.getByRole("radio", { name: "Editorial Serif", exact: true }).click();
		await page.keyboard.press("Escape");
		if (mobile) await page.getByRole("tab", { name: "Preview", exact: true }).click();
		const resume = page.getByRole("article", { name: "Resume sheet", exact: true });
		const resumeHeader = await resume.locator("header").innerHTML();
		const resumeTypography = await resume.locator("header").evaluate((header) => {
			const style = getComputedStyle(header.querySelector("h1")!);
			return { font: style.fontFamily, color: style.color };
		});
		if (mobile) await page.getByRole("tab", { name: "Edit", exact: true }).click();

		const menu = page.getByRole("button", { name: /^Resume switcher/ });
		await menu.click();
		await page.getByRole("menuitem", { name: "Cover letter", exact: true }).click();
		await expect(page.getByRole("heading", { name: "Cover letter", exact: true })).toBeFocused();
		await expect(page.getByRole("dialog")).toHaveCount(0);
		const sheet = page.getByRole("article", { name: "Cover letter sheet" });
		const field = page.getByRole("textbox", { name: "Letter text" });
		const exportMenu = page.getByRole("button", { name: "Export", exact: true });
		const title = page.getByRole("textbox", { name: "Letter name" });
		const saved = page.getByRole("combobox", { name: "Saved letters" });
		const newLetter = page.getByRole("button", { name: "New letter", exact: true });
		await expect(exportMenu).toBeDisabled();
		await newLetter.click();
		await expect(title).toBeFocused();
		await title.fill("First application");
		await field.fill(letter);
		await expect(sheet).toContainText("I would like to apply for the role.");
		await expect(sheet).toHaveAttribute("data-paper-size", paperSize.toLowerCase());
		await expect(sheet).toHaveAttribute("data-sheet-preset", "editorial-serif");
		expect(await sheet.locator("header").innerHTML()).toBe(resumeHeader);
		await expect(sheet.getByRole("heading", { level: 1 })).toHaveCSS(
			"font-family",
			resumeTypography.font,
		);
		await expect(sheet.getByRole("heading", { level: 1 })).toHaveCSS(
			"color",
			resumeTypography.color,
		);

		await field.fill(Array(100).fill("A paragraph about my experience.").join("\n\n"));
		await expect(page.getByText("Shorten your letter to one page for PDF or print.")).toBeVisible();
		await exportMenu.click();
		const menuItems = page.getByRole("menuitem");
		await expect(menuItems).toHaveText([
			"Download PDF",
			"Print / save as PDF",
			"Word (.docx)",
			"Plain text (.txt)",
			"Markdown (.md)",
		]);
		const printItem = page.getByRole("menuitem", { name: "Print / save as PDF", exact: true });
		await expect(printItem).toBeDisabled();
		await expect(page.getByRole("menuitem", { name: "Download PDF", exact: true })).toBeDisabled();
		const printLabelLines = await printItem.evaluate((item) => {
			const label = Array.from(item.childNodes).find((child) => child.nodeType === Node.TEXT_NODE);
			const range = document.createRange();
			range.selectNodeContents(label!);
			return range.getClientRects().length;
		});
		expect(printLabelLines).toBe(1);
		if (mobile) {
			const downloadStarted = page.waitForEvent("download");
			await page.getByRole("menuitem", { name: "Plain text (.txt)", exact: true }).click();
			const download = await downloadStarted;
			expect(
				(await readFile(await download.path(), "utf8")).match(
					/A paragraph about my experience\./gu,
				),
			).toHaveLength(100);
		} else {
			await page.keyboard.press("Escape");
		}
		await field.fill(letter);
		await newLetter.click();
		await title.fill("Second application");
		await field.fill("A separate draft for the second role.");
		await saved.selectOption({ label: "First application" });
		await expect(field).toHaveValue(letter);
		await expect(exportMenu).toBeEnabled();
		await exportMenu.click();
		const downloadStarted = page.waitForEvent("download");
		await page.getByRole("menuitem", { name: "Download PDF", exact: true }).click();
		const download = await downloadStarted;
		expect(download.suggestedFilename()).toMatch(/^First application - .+\.pdf$/u);
		await download.saveAs(testInfo.outputPath("direct-cover-letter.pdf"));

		if (!mobile) {
			for (const [label, extension] of [
				["Word (.docx)", "docx"],
				["Plain text (.txt)", "txt"],
				["Markdown (.md)", "md"],
			] as const) {
				await exportMenu.click();
				const ready = page.waitForEvent("download");
				await page.getByRole("menuitem", { name: label, exact: true }).click();
				const result = await ready;
				expect(result.suggestedFilename()).toMatch(
					new RegExp(`^First application - .+\\.${extension}$`, "u"),
				);
				const bytes = await readFile(await result.path());
				if (extension === "docx") {
					const zip = await JSZip.loadAsync(bytes);
					const document = await zip.file("word/document.xml")!.async("string");
					const relationships = await zip.file("word/_rels/document.xml.rels")!.async("string");
					expect(document).toContain("I would like to apply for the role.");
					expect(document).toContain("<w:hyperlink ");
					expect(relationships).toContain("mailto:");
					expect(document).not.toContain("A separate draft for the second role.");
				} else {
					const content = bytes.toString("utf8");
					expect(content).toContain("Dear hiring team,\n\nI would like to apply for the role.");
					expect(content).not.toContain("A separate draft for the second role.");
					expect(content).not.toContain("Work Experience");
					if (extension === "md") expect(content).toMatch(/^# .+[\s\S]*\]\(mailto:/u);
				}
			}
		}

		if (!mobile) {
			await page.getByRole("radio", { name: "75%", exact: true }).click();
			await page
				.getByRole("region", { name: "Scrollable cover letter preview" })
				.evaluate((preview) => {
					preview.scrollTop = preview.scrollHeight;
					if (preview.scrollTop === 0) throw new Error("Expected a scrolled cover letter preview.");
				});
		}
		await page.evaluate(() => {
			window.print = () => {
				document.documentElement.dataset.printReady = "true";
			};
		});
		if (mobile) {
			await exportMenu.click();
			await page.getByRole("menuitem", { name: "Print / save as PDF", exact: true }).click();
		} else await field.press("ControlOrMeta+p");
		await expect(page.locator("html")).toHaveAttribute("data-print-ready", "true");
		const pdf = await page.pdf({
			path: testInfo.outputPath("cover-letter.pdf"),
			preferCSSPageSize: true,
		});
		await page.emulateMedia({ media: "print" });
		await expect(resume).toHaveCount(0);
		await expect(field).toBeHidden();
		await expect(sheet).toBeVisible();
		const pdfSource = pdf.toString("latin1");
		expect(pdfSource.match(/\/Type \/Page\b/gu)).toHaveLength(1);
		expect(pdfSource).toMatch(
			paperSize === "Letter"
				? /\/MediaBox \[0 0 612 792\]/u
				: /\/MediaBox \[0 0 594(?:\.\d+)? 841(?:\.\d+)?\]/u,
		);
		await page.emulateMedia({ media: "screen" });
		await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

		await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
		await page.reload();
		await expect(field).toHaveValue(letter);
		await saved.selectOption({ label: "Second application" });
		await expect(field).toHaveValue("A separate draft for the second role.");
		await page.getByRole("button", { name: "Delete letter", exact: true }).click();
		await page
			.getByRole("alertdialog")
			.getByRole("button", { name: "Delete letter", exact: true })
			.click();
		await expect(field).toHaveValue(letter);
		await page.getByRole("link", { name: "Back to resume" }).click();
		await expect(page.locator("#resume-heading")).toBeFocused();
		await expect(sheet).toHaveCount(0);
	});
}
