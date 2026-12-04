import { describe, expect, it, vi } from "vitest";
import { sampleProfileIds } from "@/data/sample-profiles";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import { backupEnvelopeSchema, parseBackupJson } from "@/schemas/backup-schema";
import { resumeDocumentSchema, resumeTitleLimit, resumeTitleSchema } from "@/schemas/resume-schema";

describe("resume schema", () => {
	it("limits new titles by visible characters and accepts older titles in backups", () => {
		const title = "👩🏽‍💻".repeat(resumeTitleLimit);
		expect(resumeTitleSchema.parse(`  ${title}  `)).toBe(title);
		expect(resumeTitleSchema.safeParse(`${title}王`).success).toBe(false);
		expect(resumeTitleSchema.safeParse("   ").success).toBe(false);
		const legacy = { ...createBlankResume(), title: `${title}王` };
		expect(parseBackupJson(JSON.stringify(legacy))).toEqual({ success: true, data: [legacy] });
	});
	it("round-trips blank and sample resumes", () => {
		const samples = sampleProfileIds.map((profileId) => createSampleResume(profileId));
		for (const resume of [createBlankResume(), ...samples]) {
			const json = JSON.stringify(resume);
			expect(resumeDocumentSchema.parse(JSON.parse(json))).toEqual(resume);
			expect(parseBackupJson(json)).toEqual({ success: true, data: [resume] });
		}
	});

	it("selects a different complete sample for each random bucket", () => {
		const random = vi.spyOn(Math, "random");
		try {
			const headlines = sampleProfileIds.map((profileId, index) => {
				random.mockReturnValue((index + 0.5) / sampleProfileIds.length);
				const expected = createSampleResume(profileId);
				const sample = createSampleResume();
				expect(sample).toMatchObject({
					title: "Sample resume",
					isSample: true,
					basics: expected.basics,
					experience: expected.experience,
				});
				return sample.basics.headline;
			});
			expect(new Set(headlines).size).toBe(sampleProfileIds.length);
		} finally {
			random.mockRestore();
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
		const sample = createSampleResume("developer");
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
