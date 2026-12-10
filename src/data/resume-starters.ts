import { createBlankResume } from "@/data/sample-resume";
import {
	coreSectionTitles,
	type ResumeBasics,
	type ResumeSectionConfig,
} from "@/schemas/resume-schema";

export const earlyCareerSections = [
	{ id: "education", type: "education", title: coreSectionTitles.education, visible: true },
	{ id: "experience", type: "experience", title: coreSectionTitles.experience, visible: true },
	{ id: "leadership", type: "custom", title: "Leadership", visible: true },
	{ id: "skills", type: "skills", title: coreSectionTitles.skills, visible: true },
	{ id: "interests", type: "custom", title: "Interests", visible: true },
] satisfies ResumeSectionConfig[];

const earlyCareerContacts = [
	{
		fullName: "Mara Villanueva",
		headline: "Information Technology Graduate",
		location: "Quezon City, Philippines",
		email: "mara.villanueva@example.com",
	},
	{
		fullName: "Kai Mendoza",
		headline: "Business Administration Graduate",
		location: "Cebu City, Philippines",
		email: "kai.mendoza@example.com",
	},
	{
		fullName: "Dani Reyes",
		headline: "Communication Graduate",
		location: "Iloilo City, Philippines",
		email: "dani.reyes@example.com",
	},
] as const;

export function hasEarlyCareerSampleContact(basics: ResumeBasics) {
	return earlyCareerContacts.some(
		({ email, fullName, headline }) =>
			basics.email.trim().toLowerCase() === email ||
			(basics.fullName.trim() === fullName && basics.headline.trim() === headline),
	);
}

export function createEarlyCareerResume() {
	const resume = createBlankResume("Early Career resume");
	const contact = earlyCareerContacts[Math.floor(Math.random() * earlyCareerContacts.length)];
	return {
		...resume,
		basics: { ...resume.basics, ...contact },
		sectionOrder: earlyCareerSections.map((section) => ({ ...section })),
		customSections: { leadership: [], interests: [] },
		appearance: { ...resume.appearance, template: "classic" as const },
	};
}
