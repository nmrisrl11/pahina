import { getResumeLinkHref } from "@/lib/resume-link";
import { stripInlineBold } from "@/lib/resume-text";
import {
	coreSectionTitles,
	type BulletItem,
	type CustomEntryItem,
	type EducationItem,
	type ExperienceItem,
	type ProjectItem,
	type ResumeBasics,
	type ResumeContent,
	type ResumeSectionConfig,
	type SkillGroupItem,
} from "@/schemas/resume-schema";

export type ContactDetail = { key: string; text: string; href?: string };
export type DocumentLink = { text: string; href: string };
export type DocumentEntry = {
	id: string;
	heading?: string;
	details?: string;
	link?: DocumentLink;
	body?: string;
	bullets?: BulletItem[];
};
export type DocumentSkills = { id: string; category: string; items: string };
type DocumentSection = { id: string; title: string } & (
	| { kind: "summary"; text: string }
	| { kind: "skills"; groups: DocumentSkills[] }
	| { kind: "entries"; entries: DocumentEntry[] }
);

const sectionTitles = {
	...coreSectionTitles,
	projects: "Projects",
	certifications: "Certifications",
	languages: "Languages",
	custom: "Additional Information",
};

export function documentSectionTitle(section: ResumeSectionConfig) {
	return section.title.trim() || sectionTitles[section.type];
}

function joinDetails(details: (string | undefined)[], separator = " · ") {
	return details
		.map((detail) => detail?.trim())
		.filter(Boolean)
		.join(separator);
}

function describeLink(href: string, label?: string): DocumentLink {
	return {
		href,
		text: label?.trim() || href.replace(/^(?:https:\/\/|mailto:)/iu, "").replace(/\/$/u, ""),
	};
}

export function documentHeader(basics: ResumeBasics) {
	const contact: ContactDetail[] = [];
	for (const key of ["location", "phone", "email"] as const) {
		const text = basics[key].trim();
		if (text) {
			const href = key === "email" ? getResumeLinkHref(`mailto:${text}`) : undefined;
			contact.push({ key, text, href });
		}
	}
	for (const link of basics.links) {
		const href = link.visible ? getResumeLinkHref(link.url) : undefined;
		if (href) contact.push({ key: `link-${link.id}`, ...describeLink(href, link.label) });
	}
	return { name: basics.fullName.trim(), headline: basics.headline.trim(), contact };
}

function visibleBullets(bullets: BulletItem[]) {
	return bullets.filter(({ visible, text }) => visible && stripInlineBold(text).trim());
}

function visibleEntries<Item extends { visible: boolean }, Entry>(
	items: Item[],
	prepare: (item: Item) => Entry | undefined,
): Entry[] {
	const entries: Entry[] = [];
	for (const item of items) {
		if (!item.visible) continue;
		const entry = prepare(item);
		if (entry) entries.push(entry);
	}
	return entries;
}

export function documentExperience(items: ExperienceItem[]): DocumentEntry[] {
	return visibleEntries(items, (item) => {
		const heading = joinDetails([item.role, item.company]);
		const details = joinDetails([
			item.employmentType,
			item.location,
			joinDetails([item.startDate, item.endDate], " – "),
		]);
		const bullets = visibleBullets(item.bullets);
		if (heading || details || bullets.length) return { id: item.id, heading, details, bullets };
	});
}

export function documentSkills(items: SkillGroupItem[]): DocumentSkills[] {
	return visibleEntries(items, (item) => {
		const category = item.category.trim();
		const skills = joinDetails(item.items, ", ");
		if (category || skills) return { id: item.id, category, items: skills };
	});
}

export function documentEducation(items: EducationItem[]): DocumentEntry[] {
	return visibleEntries(items, (item) => {
		const heading = joinDetails([item.degree, item.institution]);
		const details = joinDetails([
			item.location,
			joinDetails([item.startDate, item.endDate], " – "),
		]);
		const body = item.notes?.trim();
		if (heading || details || body) return { id: item.id, heading, details, body };
	});
}

export function documentProjects(items: ProjectItem[]): DocumentEntry[] {
	return visibleEntries(items, (item) => {
		const href = item.url && getResumeLinkHref(item.url);
		const link = href ? describeLink(href, item.urlLabel) : undefined;
		const heading = item.name.trim();
		const body = item.summary.trim();
		const bullets = visibleBullets(item.highlights);
		if (heading || link || body || bullets.length)
			return { id: item.id, heading, link, body, bullets };
	});
}

export function documentCustom(items: CustomEntryItem[]): DocumentEntry[] {
	return visibleEntries(items, (item) => {
		const heading = item.title.trim();
		const details = joinDetails([item.subtitle, item.date]);
		const bullets = visibleBullets(item.bullets);
		if (heading || details || bullets.length) return { id: item.id, heading, details, bullets };
	});
}

export function buildResumeDocument(resume: ResumeContent) {
	const sections = visibleEntries<ResumeSectionConfig, DocumentSection>(
		resume.sectionOrder,
		(section) => {
			const { id, type } = section;
			const title = documentSectionTitle(section);
			switch (type) {
				case "summary": {
					const text = resume.summary.trim();
					return text ? { id, title, kind: "summary", text } : undefined;
				}
				case "skills": {
					const groups = documentSkills(resume.skills);
					return groups.length ? { id, title, kind: "skills", groups } : undefined;
				}
			}
			const entries =
				type === "experience"
					? documentExperience(resume.experience)
					: type === "education"
						? documentEducation(resume.education)
						: type === "projects"
							? documentProjects(resume.projects)
							: Object.hasOwn(resume.customSections, id)
								? documentCustom(resume.customSections[id])
								: [];
			if (entries.length) return { id, title, kind: "entries", entries };
		},
	);
	return { ...documentHeader(resume.basics), sections };
}
