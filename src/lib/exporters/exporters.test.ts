import { createRequire } from "node:module";
import { Packer } from "docx";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import {
	downloadJsonBackup,
	readJsonBackup,
	serializeJsonBackup,
} from "@/lib/exporters/json-exporter";
import { markdownExporter, serializeResumeMarkdown } from "@/lib/exporters/markdown-exporter";
import { printExporter } from "@/lib/exporters/print-exporter";
import { serializeResumeText } from "@/lib/exporters/text-exporter";
import { createWordDocument } from "@/lib/exporters/word-exporter";
import { resumeExportFilename, workspaceBackupFilename } from "@/lib/filename";

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

it("uses the candidate's name order and produces filesystem-safe backup and resume names", () => {
	const resume = createSampleResume("developer");
	resume.basics.fullName = "  Mara / Reyes: Dela Cruz  ";
	expect(resumeExportFilename(resume, "pdf")).toBe("Mara Reyes Dela Cruz - Resume.pdf");
	expect(resumeExportFilename(resume, "docx")).toBe("Mara Reyes Dela Cruz - Resume.docx");
	expect(resumeExportFilename(resume, "txt")).toBe("Mara Reyes Dela Cruz - Resume.txt");
	expect(resumeExportFilename(resume, "md")).toBe("Mara Reyes Dela Cruz - Resume.md");
	expect(resumeExportFilename({ ...createBlankResume("CON"), title: "CON" }, "json")).toBe(
		"_CON.json",
	);
	expect(resumeExportFilename(createBlankResume(" .. / "), "json")).toBe("Resume.json");
	resume.basics.fullName = "a".repeat(140);
	expect(resumeExportFilename(resume, "pdf")).toBe("a".repeat(111) + " - Resume.pdf");
	expect(workspaceBackupFilename(new Date("2026-12-03T12:00:00Z"))).toBe(
		"Pahina Backup - 2026-12-03.json",
	);
});

describe("plain-text exporter", () => {
	it("preserves visible section order and link destinations and strips bullet markup", () => {
		const resume = createSampleResume("developer");
		resume.basics.fullName = "Léa María Nguyễn";
		resume.basics.links.push({
			id: "hidden",
			label: "Hidden link",
			url: "https://example.com/hidden",
			visible: false,
		});
		resume.basics.links.push({
			id: "invalid",
			label: "Invalid link",
			url: "http://example.com/invalid",
			visible: true,
		});
		resume.experience[0].bullets[1].visible = false;
		resume.experience[1].visible = false;
		resume.sectionOrder[2].visible = false;
		resume.sectionOrder.push({ id: "projects", type: "projects", title: "", visible: true });
		resume.projects.push({
			id: "portfolio",
			name: "",
			url: "https://example.com/new",
			summary: "",
			highlights: [],
			visible: true,
		});
		const [summary, experience, skills, education, projects] = resume.sectionOrder;
		resume.sectionOrder = [summary, education, projects, experience, skills];
		const text = serializeResumeText(resume);
		expect(text.startsWith("Léa María Nguyễn\n")).toBe(true);
		expect(text).toContain("Portfolio (https://example.com/)");
		expect(text).toContain("- Rebuilt an inventory dashboard in React and TypeScript");
		expect(text).toMatch(
			/Summary[\s\S]+Education[\s\S]+Projects\nexample.com\/new \(https:\/\/example.com\/new\)[\s\S]+Work Experience/u,
		);
		for (const hidden of [
			"Hidden link",
			"Invalid link",
			"Partnered with design",
			"Junior Web Developer",
			"\nSkills\n",
			"**",
		]) {
			expect(text).not.toContain(hidden);
		}
		expect(serializeResumeText(createBlankResume())).toBe("");
	});
});

describe("Markdown exporter", () => {
	it("writes the visible headings, bullets, and links in resume order", async () => {
		const resume = createSampleResume("developer");
		resume.basics.fullName = "Léa María Nguyễn";
		resume.basics.email = "lea@example.com";
		resume.basics.links = [
			{
				id: "visible",
				label: "Case study [2026]",
				url: "https://example.com/notes(v2)?a=1&b=2",
				visible: true,
			},
			{ id: "hidden", label: "Hidden link", url: "https://example.com/hidden", visible: false },
			{ id: "invalid", label: "Invalid link", url: "javascript:alert(1)", visible: true },
		];
		resume.summary = "1. Kept as text\r\n<aside>draft</aside>";
		resume.experience[0].bullets[0].text =
			"Built **accessible\r\nforms** [pilot].\r\n- Continued here.";
		resume.experience[0].bullets[1].text = "Hidden bullet";
		resume.experience[0].bullets[1].visible = false;
		resume.experience[1].visible = false;
		const [summary, experience, skills, education] = resume.sectionOrder;
		resume.sectionOrder = [
			education,
			{ id: "projects", type: "projects", title: "Projects #1", visible: true },
			{ ...summary, title: "Profile" },
			experience,
			{ ...skills, visible: false },
		];
		resume.projects = [
			{
				id: "project",
				visible: true,
				name: "Forms audit",
				summary: "",
				url: "https://example.com/audit",
				urlLabel: "Project site",
				highlights: [],
			},
		];

		const markdown = serializeResumeMarkdown(resume);
		expect(markdown).toMatch(/^# Léa María Nguyễn\n\n/u);
		expect(markdown.split("\n").filter((line) => line.startsWith("## "))).toEqual([
			"## Education",
			"## Projects \\#1",
			"## Profile",
			"## Work Experience",
		]);
		expect(markdown).toContain("[lea@example.com](mailto:lea@example.com)");
		expect(markdown).toContain(
			"[Case study \\[2026\\]](https://example.com/notes\\(v2\\)?a=1\\&b=2)",
		);
		expect(markdown).toContain("### Forms audit\n\n[Project site](https://example.com/audit)");
		expect(markdown).toContain("1\\. Kept as text  \n\\<aside\\>draft\\</aside\\>");
		expect(markdown).toContain(
			"- Built **accessible**  \n  **forms** \\[pilot\\].  \n  \\- Continued here.",
		);
		for (const omitted of [
			"Hidden link",
			"Invalid link",
			"Hidden bullet",
			"Junior Web Developer",
			"## Skills",
		]) {
			expect(markdown).not.toContain(omitted);
		}
		expect(markdown).not.toContain("\r");
		expect(serializeResumeMarkdown(createBlankResume())).toBe("");
		const file = await markdownExporter.createBlob(resume);
		expect(file.type).toBe("text/markdown;charset=utf-8");
		expect(await file.text()).toBe(markdown);
	});
});

describe("Word exporter", () => {
	it("writes native Word headings, bullets, and links without hidden entries", async () => {
		const resume = createSampleResume("developer");
		resume.basics.fullName = "Léa María Nguyễn";
		resume.appearance.paperSize = "letter";
		resume.summary = "Accessibility in Hà Nội and 中文.";
		resume.experience[0].bullets[1].visible = false;
		resume.experience[1].visible = false;
		const [summary, experience, skills, education] = resume.sectionOrder;
		resume.sectionOrder = [summary, education, experience, skills];
		const require = createRequire(import.meta.url);
		const zip = createRequire(require.resolve("docx"))("jszip") as typeof import("jszip");
		const archive = await zip.loadAsync(await Packer.toArrayBuffer(createWordDocument(resume)));
		const document = await archive.file("word/document.xml")?.async("string");
		const links = await archive.file("word/_rels/document.xml.rels")?.async("string");
		expect(document).toContain("Léa María Nguyễn");
		expect(document).toContain("Accessibility in Hà Nội and 中文.");
		expect(document).toContain('w:val="Heading1"');
		expect(document).toMatch(/>Summary<.*>Education<.*>Work Experience<.*>Skills</su);
		expect(document).toContain("<w:numPr>");
		expect(document).toContain('w:w="12240"');
		expect(document).not.toContain("Partnered with design");
		expect(document).not.toContain("Junior Web Developer");
		expect(links).toContain('Target="https://example.com/"');
	});
});

describe("JSON exporter", () => {
	it("round-trips one resume, a workspace, and a bare resume", async () => {
		const sample = createSampleResume("developer");
		sample.sectionOrder[2].title = "Technical Skills";
		sample.sectionOrder.unshift(sample.sectionOrder.pop()!);
		sample.sectionOrder[2].visible = false;
		sample.appearance.paperSize = "letter";
		sample.experience[0].visible = false;
		const time = new Date("2026-12-03T12:00:00Z");
		for (const resumes of [[], [sample], [sample, createBlankResume()]]) {
			const json = serializeJsonBackup(resumes, time);
			expect(json).toContain('"exportedAt": "2026-12-03T12:00:00.000Z"');
			expect(await readJsonBackup(new Blob([json]))).toEqual({ success: true, data: resumes });
		}
		expect(await readJsonBackup(new Blob([JSON.stringify(sample)]))).toEqual({
			success: true,
			data: [sample],
		});
	});

	it("returns field-level validation errors and handles unreadable files", async () => {
		const resume = createBlankResume();
		const json = JSON.stringify({ ...resume, experience: undefined });
		expect(await readJsonBackup(new Blob([json]))).toMatchObject({
			success: false,
			issues: [{ path: "experience" }],
		});
		expect(
			await readJsonBackup({ text: () => Promise.reject(new Error("Unreadable")) }),
		).toMatchObject({ success: false });
	});

	it("downloads the correct filename and releases the object URL", async () => {
		vi.useFakeTimers();
		const link = { href: "", download: "", click: vi.fn(), remove: vi.fn() };
		vi.stubGlobal("document", { createElement: () => link, body: { append: vi.fn() } });
		vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:backup");
		const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});

		downloadJsonBackup([createSampleResume("developer")], "Resume.json");
		expect(link).toMatchObject({ href: "blob:backup", download: "Resume.json" });
		expect(link.click).toHaveBeenCalledOnce();
		expect(link.remove).toHaveBeenCalledOnce();
		await vi.advanceTimersByTimeAsync(1_000);
		expect(revoke).toHaveBeenCalledWith("blob:backup");
	});
});

describe("browser print adapter", () => {
	it("sets the print title and restores it after print or cancellation", async () => {
		const document = { title: "Pahina" };
		const browser = Object.assign(new EventTarget(), {
			print: vi.fn(() => expect(document.title).toBe("Jordan Santos - Resume")),
		});
		vi.stubGlobal("document", document);
		vi.stubGlobal("window", browser);
		await printExporter.export(createSampleResume("developer"), {
			filename: "Jordan Santos - Resume.pdf",
		});

		expect(browser.print).toHaveBeenCalledOnce();
		browser.dispatchEvent(new Event("afterprint"));
		expect(document.title).toBe("Pahina");
	});

	it("restores the title when print throws", async () => {
		const document = { title: "Pahina" };
		const browser = Object.assign(new EventTarget(), {
			print: () => {
				throw new Error("Print unavailable");
			},
		});
		vi.stubGlobal("document", document);
		vi.stubGlobal("window", browser);

		await expect(
			printExporter.export(createSampleResume("developer"), { filename: "Resume.pdf" }),
		).rejects.toThrow("Print unavailable");
		expect(document.title).toBe("Pahina");
	});
});
