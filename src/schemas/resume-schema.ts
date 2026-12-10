import { z } from "zod";

const coreSectionTypes = ["summary", "experience", "skills", "education"] as const;
export const coreSectionTitles = {
	summary: "Summary",
	experience: "Work Experience",
	skills: "Skills",
	education: "Education",
} as const satisfies Record<(typeof coreSectionTypes)[number], string>;

export type CoreSectionType = keyof typeof coreSectionTitles;

export function isCoreSectionType(type: SectionType): type is CoreSectionType {
	return Object.hasOwn(coreSectionTitles, type);
}

const sectionTypeSchema = z.enum([
	...coreSectionTypes,
	"projects",
	"certifications",
	"languages",
	"custom",
]);

const visibleItem = { id: z.string().min(1), visible: z.boolean() };
const dateRange = { startDate: z.string(), endDate: z.string() };
const timestampSchema = z.int().nonnegative();

const contactLinkSchema = z.strictObject({
	...visibleItem,
	label: z.string(),
	url: z.string(),
});

const basicsSchema = z.strictObject({
	fullName: z.string(),
	headline: z.string(),
	location: z.string(),
	phone: z.string(),
	email: z.string(),
	links: z.array(contactLinkSchema),
});

const bulletSchema = z.strictObject({ ...visibleItem, text: z.string() });

const experienceSchema = z.strictObject({
	...visibleItem,
	...dateRange,
	role: z.string(),
	company: z.string(),
	employmentType: z.string(),
	location: z.string(),
	bullets: z.array(bulletSchema),
});

const skillGroupSchema = z.strictObject({
	...visibleItem,
	category: z.string(),
	items: z.array(z.string()),
});

const educationSchema = z.strictObject({
	...visibleItem,
	...dateRange,
	institution: z.string(),
	degree: z.string(),
	location: z.string().optional(),
	notes: z.string().optional(),
});

const projectSchema = z.strictObject({
	...visibleItem,
	name: z.string(),
	url: z.string().optional(),
	urlLabel: z.string().optional(),
	summary: z.string(),
	highlights: z.array(bulletSchema),
});

const customEntrySchema = z.strictObject({
	...visibleItem,
	title: z.string(),
	subtitle: z.string().optional(),
	date: z.string().optional(),
	bullets: z.array(bulletSchema),
});

const sectionConfigSchema = z.strictObject({
	...visibleItem,
	type: sectionTypeSchema,
	title: z.string(),
});

const resumeAppearanceSchema = z.strictObject({
	paperSize: z.enum(["a4", "letter"]),
	preset: z.enum(["modern-sans", "editorial-serif", "classic-clean"]),
	density: z.enum(["compact", "balanced", "airy"]),
	margin: z.enum(["narrow", "standard", "wide"]),
	template: z.literal("classic").optional(),
});

export const coverLetterTitleLimit = 120;
const coverLetterSchema = z.strictObject({
	id: z.uuid(),
	title: z.string().max(coverLetterTitleLimit),
	text: z.string(),
});

const resumeContentSchema = z.strictObject({
	title: z.string().min(1),
	basics: basicsSchema,
	summary: z.string(),
	coverLetter: z.string().optional(),
	coverLetters: z
		.array(coverLetterSchema)
		.refine((letters) => new Set(letters.map(({ id }) => id)).size === letters.length, {
			message: "Cover letter IDs must be unique.",
		})
		.optional(),
	experience: z.array(experienceSchema),
	skills: z.array(skillGroupSchema),
	education: z.array(educationSchema),
	projects: z.array(projectSchema),
	customSections: z.record(z.string().min(1), z.array(customEntrySchema)),
	sectionOrder: z.array(sectionConfigSchema),
	appearance: resumeAppearanceSchema,
});

export const resumeTitleLimit = 120;
const titleSegmenter = new Intl.Segmenter();

export function countResumeTitleCharacters(value: string): number {
	return Array.from(titleSegmenter.segment(value)).length;
}

export function truncateResumeTitle(value: string, limit = resumeTitleLimit): string {
	let length = 0;
	for (const { index } of titleSegmenter.segment(value)) {
		if (length === limit) return value.slice(0, index);
		length++;
	}
	return value;
}

// Existing documents and backups keep their original titles until the user renames them.
export const resumeTitleSchema = z
	.string()
	.trim()
	.min(1, "Enter a resume title.")
	.refine((value) => truncateResumeTitle(value) === value, {
		message: `Use ${resumeTitleLimit} characters or fewer.`,
	});

export const resumeDocumentSchema = resumeContentSchema
	.extend({
		id: z.uuid(),
		schemaVersion: z.literal(1),
		isSample: z.boolean(),
		createdAt: timestampSchema,
		updatedAt: timestampSchema,
	})
	.superRefine(({ sectionOrder }, ctx) => {
		const usedIds = new Set<string>();
		const usedTypes = new Set<SectionType>();

		for (const [index, section] of sectionOrder.entries()) {
			if (usedIds.has(section.id)) {
				ctx.addIssue({
					code: "custom",
					path: ["sectionOrder", index, "id"],
					message: "Section IDs must be unique.",
				});
			}
			usedIds.add(section.id);

			if (section.type !== "custom" && usedTypes.has(section.type)) {
				ctx.addIssue({
					code: "custom",
					path: ["sectionOrder", index, "type"],
					message: "This section type can appear only once.",
				});
			}
			usedTypes.add(section.type);
		}
	});

type SectionType = z.infer<typeof sectionTypeSchema>;
export type ResumeContactLink = z.infer<typeof contactLinkSchema>;
export type ResumeBasics = z.infer<typeof basicsSchema>;
export type BulletItem = z.infer<typeof bulletSchema>;
export type ExperienceItem = z.infer<typeof experienceSchema>;
export type SkillGroupItem = z.infer<typeof skillGroupSchema>;
export type EducationItem = z.infer<typeof educationSchema>;
export type ProjectItem = z.infer<typeof projectSchema>;
export type CustomEntryItem = z.infer<typeof customEntrySchema>;
export type ResumeSectionConfig = z.infer<typeof sectionConfigSchema>;
export type ResumeAppearance = z.infer<typeof resumeAppearanceSchema>;
export type PaperSize = ResumeAppearance["paperSize"];
export type ResumeContent = z.infer<typeof resumeContentSchema>;
export type CoverLetter = z.infer<typeof coverLetterSchema>;
export type ResumeDocument = z.infer<typeof resumeDocumentSchema>;
