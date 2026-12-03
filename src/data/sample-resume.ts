import {
	sampleProfileIds,
	sampleProfiles,
	type SampleProfile,
	type SampleProfileId,
} from "@/data/sample-profiles";
import {
	coreSectionTitles,
	type CoreSectionType,
	type ResumeDocument,
} from "@/schemas/resume-schema";

export function createBlankResume(title = "Untitled resume"): ResumeDocument {
	const now = Date.now();

	return {
		id: crypto.randomUUID(),
		schemaVersion: 1,
		title,
		isSample: false,
		basics: {
			fullName: "",
			headline: "",
			location: "",
			phone: "",
			email: "",
			links: [],
		},
		summary: "",
		experience: [],
		skills: [],
		education: [],
		projects: [],
		customSections: {},
		sectionOrder: (Object.keys(coreSectionTitles) as CoreSectionType[]).map((type) => ({
			id: type,
			type,
			title: coreSectionTitles[type],
			visible: true,
		})),
		appearance: {
			paperSize: "a4",
			preset: "modern-sans",
			density: "balanced",
			margin: "standard",
		},
		createdAt: now,
		updatedAt: now,
	};
}

export function createSampleResume(
	profileId: SampleProfileId = sampleProfileIds[
		Math.floor(Math.random() * sampleProfileIds.length)
	],
): ResumeDocument {
	const profile: SampleProfile = sampleProfiles[profileId];
	const sample = createBlankResume("Sample resume");

	return {
		...sample,
		isSample: true,
		basics: {
			...sample.basics,
			...profile.basics,
			links: profile.portfolio
				? [{ id: "portfolio", label: "Portfolio", url: profile.portfolio, visible: true }]
				: [],
		},
		summary: profile.summary,
		experience: profile.experience.map(({ location, bullets, ...entry }, index) => {
			const id = `experience-${index + 1}`;
			return {
				...entry,
				id,
				location: location ?? profile.basics.location,
				visible: true,
				bullets: bullets.map((text, bulletIndex) => ({
					id: `${id}-bullet-${bulletIndex + 1}`,
					text,
					visible: true,
				})),
			};
		}),
		skills: profile.skills.map(({ category, items }, index) => ({
			id: `skill-${index + 1}`,
			category,
			items: [...items],
			visible: true,
		})),
		education: profile.education.map((entry, index) => ({
			...entry,
			id: `education-${index + 1}`,
			visible: true,
		})),
	};
}
