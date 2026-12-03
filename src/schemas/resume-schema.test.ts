import { describe, expect, it } from "vitest";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import { backupEnvelopeSchema, parseBackupJson } from "@/schemas/backup-schema";
import { resumeDocumentSchema } from "@/schemas/resume-schema";

describe("resume schema", () => {
	it("round-trips blank and sample resumes", () => {
		for (const resume of [createBlankResume(), createSampleResume()]) {
			const json = JSON.stringify(resume);
			expect(resumeDocumentSchema.parse(JSON.parse(json))).toEqual(resume);
			expect(parseBackupJson(json)).toEqual({ success: true, data: [resume] });
		}
	});

	it("keeps partially typed contact values for editing and ATS feedback", () => {
		const resume = createBlankResume();
		resume.basics.email = "mara@";
		resume.basics.links.push({ id: "link", label: "", url: "https:", visible: true });

		expect(resumeDocumentSchema.parse(resume).basics).toEqual(resume.basics);
	});

	it("allows optional sections to move while preserving core order", () => {
		const resume = createBlankResume();
		resume.sectionOrder.push(
			{ id: "custom-a", type: "custom", title: "Volunteer Work", visible: true },
			{ id: "certifications", type: "certifications", title: "Certifications", visible: true },
		);
		resume.customSections.certifications = [
			{ id: "certificate", title: "Accessibility Fundamentals", visible: true, bullets: [] },
		];
		resume.sectionOrder.splice(4, 2, resume.sectionOrder[5], resume.sectionOrder[4]);
		expect(resumeDocumentSchema.safeParse(resume).success).toBe(true);

		resume.sectionOrder.unshift({
			id: "language",
			type: "languages",
			title: "Languages",
			visible: true,
		});
		expect(resumeDocumentSchema.safeParse(resume).success).toBe(false);
	});

	it("rejects duplicate section identifiers and unsupported schema versions", () => {
		const resume = createBlankResume();
		resume.sectionOrder.push({
			id: "summary",
			type: "custom",
			title: "Volunteer Work",
			visible: true,
		});

		expect(resumeDocumentSchema.safeParse(resume).success).toBe(false);
		expect(
			resumeDocumentSchema.safeParse({ ...createBlankResume(), schemaVersion: 2 }).success,
		).toBe(false);
	});
});

describe("backup JSON", () => {
	const metadata = { app: "pahina", exportVersion: 1, exportedAt: "2026-12-03T10:00:00.000Z" };

	it("round-trips a workspace envelope with hidden content and appearance settings", () => {
		const sample = createSampleResume();
		sample.basics.links[0].visible = false;
		sample.appearance.paperSize = "letter";
		const resumes = [sample, createBlankResume()];
		const envelope = backupEnvelopeSchema.parse({ ...metadata, resumes });

		expect(parseBackupJson(JSON.stringify(envelope))).toEqual({ success: true, data: resumes });
	});

	it("returns useful paths for invalid backup fields and invalid JSON", () => {
		const resume = createBlankResume();
		const result = parseBackupJson(
			JSON.stringify({
				...metadata,
				resumes: [{ ...resume, appearance: { ...resume.appearance, paperSize: "tabloid" } }],
			}),
		);

		expect(result).toMatchObject({
			success: false,
			issues: [{ path: "resumes.0.appearance.paperSize" }],
		});
		expect(
			parseBackupJson(JSON.stringify({ ...metadata, exportVersion: 2, resumes: [] })),
		).toMatchObject({
			success: false,
			issues: [{ path: "exportVersion" }],
		});
		expect(parseBackupJson("{")).toEqual({
			success: false,
			issues: [{ path: "", message: "The file contains invalid JSON." }],
		});
	});
});
