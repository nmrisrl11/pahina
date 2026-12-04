import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { settingsRepository } from "@/db/repositories/settings-repository";
import type { ResumeDocument } from "@/schemas/resume-schema";

const portfolio =
	"https://example.com/portfolio/accessible-infrastructure/incident-response/observability?view=release-notes";
const applicationTitle =
	"Senior Product Design Engineer, Platform Infrastructure & Accessibility — International Applications, December 2026";
const technicalTerm = "DistributedSystemsObservabilityInstrumentation";

function identified(resume: ResumeDocument, index: number): ResumeDocument {
	return {
		...resume,
		id: `d7f20000-0000-4000-9000-${(index + 1).toString(16).padStart(12, "0")}`,
		createdAt: Date.UTC(2023, 0, 1),
		updatedAt: resume.updatedAt === 0 ? 0 : Date.UTC(2026, 11, 3) - index * 86_400_000,
	};
}

function worstCase(): ResumeDocument[] {
	const resume = createSampleResume("developer");
	const [first, second] = resume.experience;
	const customTitle =
		"Barrierefreiheitszertifizierungsdokumentation · Accessibility certification and professional development";
	return [
		{
			...resume,
			title: `${applicationTitle} · `.repeat(7) + "Final portfolio submission",
			basics: {
				fullName: "Aleksandra Đặng Thị Ngọc Hân Wiśniewska-Kowalczyk",
				email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
				headline: "Senior Product Design Engineer, Platform Infrastructure & Accessibility",
				location: "Quezon City, Metro Manila, Philippines · Remote across Southeast Asia",
				phone: "",
				links: [
					{
						id: "long-portfolio",
						visible: true,
						label: technicalTerm,
						url: portfolio,
					},
					{
						id: "invalid-portfolio",
						visible: true,
						label: "Archive",
						url: "portfolio.example.com",
					},
				],
			},
			summary: [
				"I lead platform design for teams working across time zones and improve access to essential services.",
				"I design incident-response tools and audit keyboard access, document structure, and internationalization.",
				"I work with researchers, support teams, and engineers to improve onboarding, resolve issues, and publish implementation guidance.",
				"My recent work includes an accessibility audit of enterprise dashboards and a migration to shared web components.",
				"Earlier roles focused on web performance, developer tools, and documentation for distributed teams.",
			].join(" "),
			experience: Array.from({ length: 14 }, (_, index) => {
				const entry = index % 2 === 0 ? first : second;
				return {
					...entry,
					id: `past-role-${index}`,
					role: index === 0 ? "Senior Platform Engineer and Accessibility Lead" : entry.role,
					bullets: Array.from({ length: index === 0 ? 10 : 4 }, (_, bullet) => ({
						id: `role-${index}-bullet-${bullet}`,
						visible: bullet !== 3,
						text:
							bullet === 0
								? "Introduced shared keyboard interaction patterns across onboarding, reporting, and account management. Published migration guidance for partner teams and coordinated design reviews, accessibility testing, and performance checks throughout each release."
								: entry.bullets[bullet % entry.bullets.length].text,
					})),
				};
			}),
			skills: [
				{
					id: "skill-group",
					visible: true,
					category: "Platform engineering",
					items: [
						technicalTerm,
						"TypeScript",
						"C++",
						"Design systems",
						"Web accessibility",
						"Incident response",
						"Performance",
						"Observability",
						"Testing",
						"Continuous integration",
						"Documentation",
						"Internationalization",
					],
				},
				...resume.skills,
			],
			projects: [
				{
					id: "portfolio-project",
					visible: true,
					name: "城市交通无障碍地图",
					url: portfolio,
					summary: "Published a multilingual transit accessibility audit.",
					highlights: [],
				},
			],
			sectionOrder: [
				...resume.sectionOrder,
				{ id: "projects", type: "projects", title: "Projects", visible: true },
				{ id: "custom-long", type: "custom", title: customTitle, visible: true },
			],
			customSections: {
				"custom-long": [
					{
						id: "custom-item",
						visible: true,
						title: "Đặng Thị Ngọc Hân · Community accessibility review",
						bullets: [],
					},
				],
			},
		},
		{
			...createBlankResume("👩🏽‍💻 Priya · Frontend"),
			basics: { ...resume.basics, fullName: "نور الهدى عبد الرحمن" },
		},
		{ ...createBlankResume("王秀英 · 城市交通无障碍地图"), updatedAt: 0 },
		createBlankResume("J"),
		createBlankResume("Ólafur Darri Ólafsson · Q3 final.pdf"),
		createBlankResume("Sam Lee · **Portfolio** & <Research>"),
		createBlankResume(applicationTitle),
	];
}

const fixtures = {
	demo: () => [createSampleResume("developer")],
	worst: worstCase,
	empty: () => [],
	one: () => [
		{ ...createBlankResume("J"), basics: { ...createBlankResume().basics, fullName: "J" } },
	],
	many: () =>
		Array.from({ length: 1284 }, (_, index) =>
			createBlankResume(`Application ${index + 1} · Platform engineering`),
		),
};

if (import.meta.env.DEV) {
	const requested = new URLSearchParams(location.search).get("data");
	const data =
		requested && Object.hasOwn(fixtures, requested) ? (requested as keyof typeof fixtures) : "demo";
	document.querySelector(`[href="?data=${data}"]`)?.setAttribute("aria-current", "true");
	if (!(await settingsRepository.get()).hasInitializedWorkspace) {
		await resumeRepository.importMany(fixtures[data]().map(identified), "replace");
	}
	await import("@/main");
}
