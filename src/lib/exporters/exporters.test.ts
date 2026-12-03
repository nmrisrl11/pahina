import { afterEach, describe, expect, it, vi } from "vitest";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import {
	downloadJsonBackup,
	readJsonBackup,
	serializeJsonBackup,
} from "@/lib/exporters/json-exporter";
import { printExporter } from "@/lib/exporters/print-exporter";
import { resumeExportFilename, workspaceBackupFilename } from "@/lib/filename";

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

it("uses the candidate's name order and produces filesystem-safe backup and resume names", () => {
	const resume = createSampleResume();
	resume.basics.fullName = "  Mara / Reyes: Dela Cruz  ";
	expect(resumeExportFilename(resume, "pdf")).toBe("Mara Reyes Dela Cruz - Resume.pdf");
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

describe("JSON exporter", () => {
	it("round-trips one resume, a workspace, and a bare resume", async () => {
		const sample = createSampleResume();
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

		downloadJsonBackup([createSampleResume()], "Resume.json");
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
			print: vi.fn(() => expect(document.title).toBe("Mara Reyes - Resume")),
		});
		vi.stubGlobal("document", document);
		vi.stubGlobal("window", browser);
		await printExporter.export(createSampleResume(), { filename: "Mara Reyes - Resume.pdf" });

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
			printExporter.export(createSampleResume(), { filename: "Resume.pdf" }),
		).rejects.toThrow("Print unavailable");
		expect(document.title).toBe("Pahina");
	});
});
