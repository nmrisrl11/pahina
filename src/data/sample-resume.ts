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

export function createSampleResume(): ResumeDocument {
	return {
		...createBlankResume("Sample resume"),
		isSample: true,
		basics: {
			fullName: "Mara Reyes",
			headline: "Front-end Developer",
			location: "Quezon City, Philippines",
			phone: "",
			email: "mara.reyes@example.com",
			links: [{ id: "portfolio", label: "Portfolio", url: "https://example.com", visible: true }],
		},
		summary:
			"Front-end developer who builds accessible tools for operations teams. Experienced in React, TypeScript, and working with designers to turn complex workflows into clear, responsive interfaces.",
		experience: [
			{
				id: "harborfield",
				role: "Front-end Developer",
				company: "Harborfield Studio",
				employmentType: "Full-time",
				location: "Quezon City, Philippines",
				startDate: "Jul 2023",
				endDate: "Present",
				visible: true,
				bullets: [
					{
						id: "inventory",
						text: "Rebuilt an inventory dashboard in **React and TypeScript**, cutting load time from 4 seconds to 2 seconds.",
						visible: true,
					},
					{
						id: "accessibility",
						text: "Partnered with design to add keyboard navigation and consistent focus states across eight workflows.",
						visible: true,
					},
				],
			},
			{
				id: "cedarline",
				role: "Junior Web Developer",
				company: "Cedarline Digital",
				employmentType: "Full-time",
				location: "Makati, Philippines",
				startDate: "Aug 2021",
				endDate: "Jun 2023",
				visible: true,
				bullets: [
					{
						id: "components",
						text: "Built reusable form components for three client portals and documented common validation patterns.",
						visible: true,
					},
					{
						id: "tests",
						text: "Added **Playwright** coverage for account setup and checkout flows.",
						visible: true,
					},
				],
			},
		],
		skills: [
			{
				id: "frontend",
				category: "Front-end",
				items: ["React", "TypeScript", "HTML", "CSS"],
				visible: true,
			},
			{
				id: "testing",
				category: "Testing and Tools",
				items: ["Vitest", "Playwright", "Git", "Vite"],
				visible: true,
			},
		],
		education: [
			{
				id: "degree",
				institution: "Polytechnic University of the Philippines",
				degree: "BS in Information Technology",
				location: "Manila, Philippines",
				startDate: "2017",
				endDate: "2021",
				visible: true,
			},
		],
	};
}
