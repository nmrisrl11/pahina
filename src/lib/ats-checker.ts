import { getResumeLinkHref } from "@/lib/resume-link";
import { stripInlineBold } from "@/lib/resume-text";
import {
	coreSectionTitles,
	isCoreSectionType,
	type BulletItem,
	type ResumeContent,
} from "@/schemas/resume-schema";

type AtsCheck =
	| "missing-contact"
	| "invalid-link"
	| "summary-length"
	| "dense-bullet"
	| "bullet-count"
	| "page-overflow"
	| "standard-headings"
	| "linear-reading-order";

export interface AtsFinding {
	check: AtsCheck;
	severity: "pass" | "info" | "warning";
	message: string;
	target?: { sectionId?: string; entryId?: string; itemId?: string };
}

export interface AtsPageEstimate {
	pageCount: number;
	lastPageLineCount?: number;
}

type AtsContent = Pick<
	ResumeContent,
	"basics" | "summary" | "experience" | "projects" | "customSections" | "sectionOrder"
>;

const wordSegmenter =
	typeof Intl.Segmenter === "function"
		? new Intl.Segmenter("en", { granularity: "word" })
		: undefined;

function exceedsWordLimit(text: string, limit: number) {
	let wordCount = 0;
	if (!wordSegmenter) {
		for (const _word of text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu)) {
			if (++wordCount > limit) return true;
		}
		return false;
	}

	for (const { isWordLike } of wordSegmenter.segment(text)) {
		if (isWordLike && ++wordCount > limit) return true;
	}
	return false;
}

function exceedsCharacterLimit(text: string, limit: number) {
	const displayed = stripInlineBold(text).trim();
	let length = 0;
	for (const _character of displayed) {
		if (++length > limit) return true;
	}
	return false;
}

function checkBullets(
	findings: AtsFinding[],
	bullets: BulletItem[],
	sectionId: string,
	entryId: string,
	countPerRole = false,
) {
	let visibleCount = 0;
	for (const bullet of bullets) {
		if (!bullet.visible) continue;
		visibleCount++;
		if (exceedsCharacterLimit(bullet.text, 240)) {
			findings.push({
				check: "dense-bullet",
				severity: "info",
				message: "Shorten this bullet to about 240 characters.",
				target: { sectionId, entryId, itemId: bullet.id },
			});
		}
	}

	if (countPerRole && visibleCount > 7) {
		findings.push({
			check: "bullet-count",
			severity: "info",
			message: "Keep this role to seven visible bullets or fewer.",
			target: { sectionId, entryId },
		});
	}
}

export function checkAts(resume: AtsContent, pages?: AtsPageEstimate): AtsFinding[] {
	const findings: AtsFinding[] = [];
	const { fullName, email, location, links } = resume.basics;
	const missing = [
		!fullName.trim() && "name",
		!email.trim() && "email",
		!location.trim() && "location",
	].filter(Boolean);
	if (missing.length) {
		findings.push({
			check: "missing-contact",
			severity: "warning",
			message: `Add your ${missing.join(", ")}.`,
		});
	}

	for (const link of links) {
		if (link.visible && !getResumeLinkHref(link.url)) {
			findings.push({
				check: "invalid-link",
				severity: "warning",
				message: "Enter a valid HTTPS or email link.",
				target: { itemId: link.id },
			});
		}
	}

	let usesStandardHeadings = true;
	for (const { id, type, visible, title } of resume.sectionOrder) {
		if (!visible) continue;
		if (isCoreSectionType(type) && title.trim() !== coreSectionTitles[type]) {
			usesStandardHeadings = false;
			findings.push({
				check: "standard-headings",
				severity: "info",
				message: `Use “${coreSectionTitles[type]}” as the section heading.`,
				target: { sectionId: id },
			});
		}

		switch (type) {
			case "summary":
				if (exceedsWordLimit(resume.summary, 75)) {
					findings.push({
						check: "summary-length",
						severity: "info",
						message: "Keep the summary to about 75 words.",
						target: { sectionId: id },
					});
				}
				break;
			case "experience":
				for (const role of resume.experience) {
					if (role.visible) checkBullets(findings, role.bullets, id, role.id, true);
				}
				break;
			case "projects":
				for (const project of resume.projects) {
					if (!project.visible) continue;
					if (project.url?.trim() && !getResumeLinkHref(project.url)) {
						findings.push({
							check: "invalid-link",
							severity: "warning",
							message: "Enter a valid HTTPS or email link for this project.",
							target: { sectionId: id, entryId: project.id },
						});
					}
					checkBullets(findings, project.highlights, id, project.id);
				}
				break;
			case "certifications":
			case "languages":
			case "custom":
				if (Object.hasOwn(resume.customSections, id)) {
					for (const entry of resume.customSections[id]) {
						if (entry.visible) checkBullets(findings, entry.bullets, id, entry.id);
					}
				}
				break;
		}
	}

	if (
		pages &&
		(pages.pageCount > 2 ||
			(pages.pageCount > 1 && (pages.lastPageLineCount === 1 || pages.lastPageLineCount === 2)))
	) {
		findings.push({
			check: "page-overflow",
			severity: "warning",
			message:
				pages.pageCount > 2
					? "The preview estimates more than two pages."
					: "Only one or two lines appear on the final page.",
		});
	}

	if (usesStandardHeadings) {
		findings.push({
			check: "standard-headings",
			severity: "pass",
			message: "Core headings follow Pahina’s standard labels.",
		});
	}
	findings.push({
		check: "linear-reading-order",
		severity: "pass",
		message: "The Pahina print template uses one column and selectable text.",
	});
	return findings;
}
