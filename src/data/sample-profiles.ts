import type {
	EducationItem,
	ExperienceItem,
	ResumeBasics,
	SkillGroupItem,
} from "@/schemas/resume-schema";

export type SampleProfile = {
	basics: Pick<ResumeBasics, "fullName" | "headline" | "location" | "email">;
	portfolio?: string;
	summary: string;
	experience: (Omit<ExperienceItem, "id" | "visible" | "bullets" | "location"> & {
		location?: string;
		bullets: string[];
	})[];
	skills: Pick<SkillGroupItem, "category" | "items">[];
	education: Omit<EducationItem, "id" | "visible">[];
};

export const sampleProfiles = {
	developer: {
		basics: {
			fullName: "Jordan Santos",
			headline: "Front-end Developer",
			location: "Quezon City, Philippines",
			email: "jordan.santos@example.com",
		},
		portfolio: "https://example.com",
		summary:
			"Front-end developer who builds accessible tools for operations teams. Experienced in React, TypeScript, and working with designers to turn complex workflows into clear, responsive interfaces.",
		experience: [
			{
				role: "Front-end Developer",
				company: "Harborfield Studio",
				employmentType: "Full-time",
				startDate: "Jul 2023",
				endDate: "Present",
				bullets: [
					"Rebuilt an inventory dashboard in **React and TypeScript**, cutting load time from 4 seconds to 2 seconds.",
					"Partnered with design to add keyboard navigation and consistent focus states across eight workflows.",
				],
			},
			{
				role: "Junior Web Developer",
				company: "Cedarline Digital",
				employmentType: "Full-time",
				location: "Makati, Philippines",
				startDate: "Aug 2021",
				endDate: "Jun 2023",
				bullets: [
					"Built reusable form components for three client portals and documented common validation patterns.",
					"Added **Playwright** coverage for account setup and checkout flows.",
				],
			},
		],
		skills: [
			{ category: "Front-end", items: ["React", "TypeScript", "HTML", "CSS"] },
			{ category: "Testing and Tools", items: ["Vitest", "Playwright", "Git", "Vite"] },
		],
		education: [
			{
				institution: "Polytechnic University of the Philippines",
				degree: "BS in Information Technology",
				location: "Manila, Philippines",
				startDate: "2017",
				endDate: "2021",
			},
		],
	},
	retail: {
		basics: {
			fullName: "Samira Haddad",
			headline: "Retail Operations Supervisor",
			location: "Mississauga, Canada",
			email: "samira.haddad@example.com",
		},
		summary:
			"Retail operations supervisor with experience in stock control, staff scheduling, and store audits. Builds practical routines that help teams keep shelves stocked and resolve inventory discrepancies.",
		experience: [
			{
				role: "Retail Operations Supervisor",
				company: "Maplewick Home Goods",
				employmentType: "Full-time",
				startDate: "Apr 2022",
				endDate: "Present",
				bullets: [
					"Plan weekly shifts for a 12-person team and coordinate deliveries around peak shopping hours.",
					"Introduced a **weekly cycle-count routine** that reduced stock variances across three departments.",
				],
			},
			{
				role: "Inventory Associate",
				company: "West Quay Market",
				employmentType: "Full-time",
				startDate: "Sep 2018",
				endDate: "Mar 2022",
				bullets: [
					"Reconciled incoming deliveries against purchase orders and logged discrepancies for suppliers.",
					"Prepared stock movement reports that helped department leads adjust reorder quantities.",
				],
			},
		],
		skills: [
			{
				category: "Inventory",
				items: ["Cycle counting", "Stock reconciliation", "Order receiving"],
			},
			{
				category: "Store Operations",
				items: ["Staff scheduling", "Point-of-sale systems", "Excel"],
			},
		],
		education: [
			{
				institution: "Lakeshore Skills College",
				degree: "Diploma in Supply Chain Operations",
				startDate: "2016",
				endDate: "2018",
			},
		],
	},
	community: {
		basics: {
			fullName: "Daniel Okafor",
			headline: "Community Programme Coordinator",
			location: "Bristol, United Kingdom",
			email: "daniel.okafor@example.com",
		},
		summary:
			"Community programme coordinator who works with local partners and volunteers to deliver public workshops. Experienced in event planning, grant reporting, and using participant feedback to improve services.",
		experience: [
			{
				role: "Community Programme Coordinator",
				company: "Bridge Row Community Trust",
				employmentType: "Full-time",
				startDate: "Nov 2022",
				endDate: "Present",
				bullets: [
					"Coordinate a monthly workshop series, including venue bookings, volunteer rotas, and accessible registration.",
					"Built a **shared attendance tracker** that gave programme leads a consistent source for grant reports.",
				],
			},
			{
				role: "Programme Assistant",
				company: "Common Steps Network",
				employmentType: "Part-time",
				startDate: "Jun 2020",
				endDate: "Oct 2022",
				bullets: [
					"Prepared workshop materials and confirmed bookings with community centres and participating groups.",
					"Summarised feedback forms into action points for the team’s monthly planning meeting.",
				],
			},
		],
		skills: [
			{
				category: "Programme Delivery",
				items: ["Event logistics", "Volunteer scheduling", "Budget tracking"],
			},
			{ category: "Reporting", items: ["Google Sheets", "Feedback analysis", "Grant reporting"] },
		],
		education: [
			{
				institution: "Westbridge College",
				degree: "BA in Social Policy",
				startDate: "2017",
				endDate: "2020",
			},
		],
	},
	learning: {
		basics: {
			fullName: "Linh Nguyễn",
			headline: "Learning Support Assistant",
			location: "Da Nang, Vietnam",
			email: "linh.nguyen@example.com",
		},
		summary:
			"Learning support assistant with experience tutoring small groups and preparing classroom materials. Collaborates with teachers to adapt activities, document progress, and help learners practise at their own pace.",
		experience: [
			{
				role: "Learning Support Assistant",
				company: "Lantern Harbor Learning Centre",
				employmentType: "Part-time",
				startDate: "Sep 2024",
				endDate: "Present",
				bullets: [
					"Lead small-group reading practice and tailor worksheets to the goals agreed with classroom teachers.",
					"Created **visual activity guides** that helped learners follow multi-step classroom tasks.",
				],
			},
			{
				role: "Literacy Tutor",
				company: "Open Shelf Reading Club",
				employmentType: "Volunteer",
				startDate: "Jan 2023",
				endDate: "Aug 2024",
				bullets: [
					"Prepared weekly reading activities and adjusted practice materials for different reading levels.",
					"Recorded attendance and shared concise progress notes with the volunteer coordinator.",
				],
			},
		],
		skills: [
			{
				category: "Learning Support",
				items: ["Small-group instruction", "Material adaptation", "Progress logging"],
			},
			{ category: "Tools", items: ["Google Classroom", "Google Docs", "Learning worksheets"] },
		],
		education: [
			{
				institution: "Eastbank Learning College",
				degree: "Diploma in Education Support",
				startDate: "2022",
				endDate: "2024",
			},
		],
	},
	finance: {
		basics: {
			fullName: "Elena García",
			headline: "Bookkeeping Assistant",
			location: "Valencia, Spain",
			email: "elena.garcia@example.com",
		},
		summary:
			"Early-career bookkeeping assistant with experience processing invoices, reconciling bank transactions, and organising records. Comfortable working with spreadsheets and following up on missing documentation.",
		experience: [
			{
				role: "Bookkeeping Assistant",
				company: "Cobalt Courtyard Services",
				employmentType: "Full-time",
				startDate: "Feb 2025",
				endDate: "Present",
				bullets: [
					"Match supplier invoices to purchase orders and flag price or quantity differences before payment.",
					"Maintain a **month-end reconciliation checklist** for bank transactions and outstanding invoices.",
				],
			},
			{
				role: "Finance Intern",
				company: "Willow Ledger Cooperative",
				employmentType: "Internship",
				startDate: "Sep 2024",
				endDate: "Jan 2025",
				bullets: [
					"Organised electronic receipts and coded expense claims for review by the finance team.",
					"Built a spreadsheet to track outstanding payments and document follow-up dates.",
				],
			},
		],
		skills: [
			{
				category: "Bookkeeping",
				items: ["Invoice matching", "Bank reconciliation", "Expense coding"],
			},
			{ category: "Tools", items: ["Excel", "Pivot tables", "Accounting ledgers"] },
		],
		education: [
			{
				institution: "Alameda Vocational Institute",
				degree: "Vocational Diploma in Accounting and Finance",
				startDate: "2022",
				endDate: "2024",
			},
		],
	},
} satisfies Record<string, SampleProfile>;

export type SampleProfileId = keyof typeof sampleProfiles;

export const sampleProfileIds: readonly SampleProfileId[] = Object.keys(
	sampleProfiles,
) as SampleProfileId[];
