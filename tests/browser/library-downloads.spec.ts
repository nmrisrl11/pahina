import { readFile, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";
import { createBlankResume } from "../../src/data/sample-resume";
import type { BackupEnvelope } from "../../src/schemas/backup-schema";
import type { ResumeDocument } from "../../src/schemas/resume-schema";

async function importResumes(page: Page, resumes: ResumeDocument[], withSnapshots = false) {
	const metadata = {
		app: "pahina" as const,
		exportedAt: new Date().toISOString(),
		resumes,
	};
	const envelope: BackupEnvelope = withSnapshots
		? {
				...metadata,
				exportVersion: 2,
				snapshots: resumes.map((resume) => ({
					id: crypto.randomUUID(),
					resumeId: resume.id,
					name: `${resume.title} history`,
					createdAt: 123,
					resume,
				})),
			}
		: { ...metadata, exportVersion: 1 };
	await importBackup(page, Buffer.from(JSON.stringify(envelope)));
}

async function importBackup(page: Page, buffer: Buffer) {
	await page.getByRole("button", { name: "Backup", exact: true }).click();
	await page.getByRole("menuitem", { name: "Import JSON", exact: true }).click();
	await page.locator('input[type="file"]').setInputFiles({
		name: "resumes.json",
		mimeType: "application/json",
		buffer,
	});
	await page.getByRole("button", { name: "Merge resumes" }).click();
	await expect(page.getByRole("alertdialog").or(page.getByRole("dialog"))).toHaveCount(0);
}

async function openLibrary(page: Page) {
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
}

async function chooseFormat(page: Page, name: string) {
	await page
		.getByRole("group", { name: "Selected resumes" })
		.getByRole("button", { name: "Export & send" })
		.click();
	await page.getByRole("menuitem", { name, exact: true }).click();
	return page.getByRole("dialog", { name: /Download resumes|Selected resume backup/u });
}

async function readDownload(page: Page, name: string) {
	const downloading = page.waitForEvent("download");
	await page.getByRole("button", { name, exact: true }).click();
	const download = await downloading;
	return { filename: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

function resumeWithName(title: string) {
	const resume = createBlankResume(title);
	resume.basics.fullName = "Mara Reyes";
	return resume;
}

function role(id: string, title: string, count: number) {
	return {
		id,
		role: title,
		company: "",
		employmentType: "",
		location: "",
		startDate: "",
		endDate: "",
		visible: true,
		bullets: Array.from({ length: count }, (_, index) => ({
			id: `${id}-${index}`,
			text: `Project ${index + 1}: Improved the accessibility of application forms.`,
			visible: true,
		})),
	};
}

test("saves successful PDFs as a ZIP, retries one failure, and flags a resume that needs print", async ({
	page,
}, testInfo) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await openLibrary(page);
	const first = resumeWithName("First draft");
	const second = resumeWithName("Second draft");
	second.appearance.paperSize = "letter";
	second.experience = [role("one", "First role", 29), role("two", "Second role", 25)];
	const oversized = resumeWithName("Oversized draft");
	oversized.experience = [role("oversized", "Long role", 100)];
	await importResumes(page, [first, second, oversized]);
	const requests: string[] = [];
	page.on("request", (request) => requests.push(request.url()));
	await page.reload();
	await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
	expect(
		requests.filter((url) => /library-downloads-|pdf-exporter-|pdf\.worker-|jszip/u.test(url)),
	).toEqual([]);
	for (const title of [first.title, second.title, oversized.title]) {
		await page.getByRole("checkbox", { name: `Select ${title}`, exact: true }).press("Space");
	}
	let workerLoads = 0;
	await page.route("**/assets/pdf.worker-*.js", (route) => {
		workerLoads += 1;
		return workerLoads === 1 ? route.abort() : route.continue();
	});
	const dialog = await chooseFormat(page, "PDF");
	await expect(dialog.getByRole("status")).toHaveText("1 of 3 files ready");
	await expect(dialog.getByText("This PDF needs browser print.")).toBeVisible();
	await expect(dialog.getByRole("link", { name: "Open resume to print" })).toHaveAttribute(
		"target",
		"_blank",
	);
	const partial = await readDownload(page, "Save ZIP");
	expect(partial.filename).toMatch(/^Pahina Resumes - .*\.zip$/u);
	const firstArchive = await JSZip.loadAsync(partial.bytes, { checkCRC32: true });
	expect(Object.keys(firstArchive.files)).toEqual(["Mara Reyes - Resume (2).pdf"]);
	const secondPdf = await firstArchive.file("Mara Reyes - Resume (2).pdf")!.async("nodebuffer");
	await writeFile(testInfo.outputPath("letter-batch.pdf"), secondPdf);
	await dialog.getByRole("button", { name: "Retry failed files" }).click();
	await expect(dialog.getByRole("status")).toHaveText("2 of 3 files ready");
	await expect(dialog.getByRole("button", { name: "Retry failed files" })).toHaveCount(0);
	const completed = await readDownload(page, "Save ZIP");
	const archive = await JSZip.loadAsync(completed.bytes, { checkCRC32: true });
	expect(Object.keys(archive.files)).toEqual([
		"Mara Reyes - Resume.pdf",
		"Mara Reyes - Resume (2).pdf",
	]);
	expect(await archive.file("Mara Reyes - Resume (2).pdf")!.async("nodebuffer")).toEqual(secondPdf);
	expect(workerLoads).toBe(3);
	await dialog.getByRole("button", { name: "Done", exact: true }).click();
	await expect(page.getByRole("button", { name: "Export & send", exact: true })).toBeFocused();
	await expect(page.getByText("3 selected", { exact: true }).first()).toBeVisible();
	await expect(page.locator("[data-resume-sheet]")).toHaveCount(0);
	for (const title of [first.title, second.title]) {
		await page.getByRole("checkbox", { name: `Select ${title}`, exact: true }).press("Space");
	}
	const printOnly = await chooseFormat(page, "PDF");
	await expect(printOnly.getByRole("status")).toHaveText("0 of 1 file ready");
	await expect(printOnly.getByRole("button", { name: /Save/u })).toHaveCount(0);
	expect(workerLoads).toBe(3);
});

test.describe("batch downloads on touch", () => {
	test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 740 } });

	test("backs up selected resumes and downloads Word, plain text, and Markdown", async ({
		page,
		browser,
		baseURL,
	}) => {
		await openLibrary(page);
		const first = resumeWithName("First draft");
		first.summary = "Private draft text.";
		first.sectionOrder[0].visible = false;
		const second = resumeWithName("Second draft");
		const unselected = resumeWithName("Unselected draft");
		await importResumes(page, [first, second, unselected], true);
		for (const resume of [first, second]) {
			await page
				.locator("label")
				.filter({
					has: page.getByRole("checkbox", { name: `Select ${resume.title}`, exact: true }),
				})
				.tap();
		}
		const toolbar = page.getByRole("group", { name: "Selected resumes" });
		for (const width of [320, 440, 820, 1440]) {
			await page.setViewportSize({ width, height: 740 });
			await expect(toolbar).toBeInViewport({ ratio: 1 });
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
			const clear = (await toolbar.getByRole("button", { name: "Clear" }).boundingBox())!;
			const download = (await toolbar
				.getByRole("button", { name: "Export & send" })
				.boundingBox())!;
			const remove = (await toolbar
				.getByRole("button", { name: "Delete selected resumes" })
				.boundingBox())!;
			for (const action of [clear, download, remove])
				expect(action.height).toBeGreaterThanOrEqual(44);
			expect(download.y).toBe(remove.y);
			expect(download.x + download.width).toBeLessThan(remove.x);
			if (width < 640) {
				expect(clear.y + clear.height).toBeLessThan(download.y);
				expect(download.width).toBeGreaterThan(remove.width);
			} else {
				expect(clear.y).toBe(download.y);
				expect(clear.x + clear.width).toBeLessThan(download.x);
			}
		}
		await page.setViewportSize({ width: 320, height: 740 });
		const backupDialog = await chooseFormat(page, "Backup selected (.json)");
		await expect(backupDialog.getByRole("status")).toHaveText("Backup ready · 2 resumes");
		const backup = await readDownload(page, "Save JSON backup");
		expect(backup.filename).toMatch(/^Pahina Selected Backup - .*\.json$/u);
		const envelope = JSON.parse(backup.bytes.toString()) as BackupEnvelope;
		expect(envelope.resumes.map(({ id }) => id)).toEqual([first.id, second.id]);
		expect(
			envelope.exportVersion === 2 && envelope.snapshots.map(({ resumeId }) => resumeId).sort(),
		).toEqual([first.id, second.id].sort());
		expect(envelope.resumes[0].summary).toBe("Private draft text.");
		expect(envelope.resumes[0].sectionOrder[0].visible).toBe(false);
		await backupDialog.getByRole("button", { name: "Done", exact: true }).tap();
		const restoredContext = await browser.newContext({ baseURL });
		try {
			const restored = await restoredContext.newPage();
			await openLibrary(restored);
			await importBackup(restored, backup.bytes);
			await expect(restored.getByRole("link", { name: /^First draft/u })).toBeVisible();
			await expect(restored.getByRole("link", { name: /^Second draft/u })).toBeVisible();
			await expect(restored.getByRole("link", { name: /^Unselected draft/u })).toHaveCount(0);
		} finally {
			await restoredContext.close();
		}

		const wordDialog = await chooseFormat(page, "Word (.docx)");
		await expect(wordDialog.getByRole("status")).toHaveText("2 of 2 files ready");
		const zip = await JSZip.loadAsync((await readDownload(page, "Save ZIP")).bytes, {
			checkCRC32: true,
		});
		expect(Object.keys(zip.files)).toEqual([
			"Mara Reyes - Resume.docx",
			"Mara Reyes - Resume (2).docx",
		]);
		const word = await JSZip.loadAsync(
			await zip.file("Mara Reyes - Resume.docx")!.async("nodebuffer"),
		);
		expect(await word.file("word/document.xml")!.async("string")).not.toContain(
			"Private draft text.",
		);
		await wordDialog.getByRole("button", { name: "Done", exact: true }).tap();

		const markdownDialog = await chooseFormat(page, "Markdown (.md)");
		await expect(markdownDialog.getByRole("status")).toHaveText("2 of 2 files ready");
		const markdownZip = await JSZip.loadAsync((await readDownload(page, "Save ZIP")).bytes);
		expect(Object.keys(markdownZip.files)).toEqual([
			"Mara Reyes - Resume.md",
			"Mara Reyes - Resume (2).md",
		]);
		expect(await markdownZip.file("Mara Reyes - Resume.md")!.async("string")).toBe(
			"# Mara Reyes\n",
		);
		await markdownDialog.getByRole("button", { name: "Done", exact: true }).tap();

		await page
			.locator("label")
			.filter({ has: page.getByRole("checkbox", { name: "Select Second draft", exact: true }) })
			.tap();
		const textDialog = await chooseFormat(page, "Plain text (.txt)");
		await expect(textDialog.getByRole("status")).toHaveText("1 of 1 file ready");
		const text = await readDownload(page, "Save file");
		expect(text.filename).toBe("Mara Reyes - Resume.txt");
		expect(text.bytes.toString()).toBe("Mara Reyes\n");
	});
});
