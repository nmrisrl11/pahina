import { buildResumeDocument } from "@/lib/resume-document";
import { stripInlineBold } from "@/lib/resume-text";
import type { ResumeContent } from "@/schemas/resume-schema";

export const jobKeywordLimit = 30;

const commonWords = new Set(
	`about above across after again all also am an and any are around as at be because been before being
	 below between both but by can could did do does doing down during each either else for from further get
	 got had has have having here how if in into is it its just let like may me more most must my neither no
	 nor not now of off on once only or other ought our out over own per same shall she should so some still
	 such than that the their them then there these they this those through to too under until up us use very
	 via was we were what when where which while who will with within would yet you your
	 ability applicant applicants apply candidate candidates company description experience including job
	 opportunity position preferred qualifications required requirements responsibilities role skills team work
	 working year years re ve ll`.split(/\s+/u),
);
const slashTerms = new Set(["ci/cd", "i/o", "tcp/ip"]);

function* words(text: string) {
	const normalized = text.normalize("NFKC").replace(/\b(?:https?:\/\/|www\.)\S+/giu, " ");
	for (const [word] of normalized.matchAll(
		/\.?[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[./][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*(?:\+{1,2}|#)?/gu,
	)) {
		const parts = slashTerms.has(word.toLowerCase()) ? [word] : word.split("/");
		for (const term of parts) {
			const key = term.toLowerCase();
			if (!/\p{L}/u.test(term) || (term.length === 1 && key !== "c" && key !== "r")) continue;
			yield { term, key };
		}
	}
}

function visibleResumeWords(resume: ResumeContent) {
	const document = buildResumeDocument(resume);
	const content = [document.headline];
	for (const section of document.sections) {
		switch (section.kind) {
			case "summary":
				content.push(section.text);
				break;
			case "skills":
				for (const { category, items } of section.groups) content.push(category, items);
				break;
			case "entries":
				for (const { heading, details, body, bullets } of section.entries) {
					content.push(heading ?? "", details ?? "", body ?? "");
					for (const { text } of bullets ?? []) content.push(text);
				}
				break;
		}
	}
	return new Set(Array.from(words(stripInlineBold(content.join("\n"))), ({ key }) => key));
}

export function matchJobKeywords(jobDescription: string, resume: ResumeContent) {
	const terms = new Map<string, { term: string; frequency: number }>();
	for (const { key, term } of words(jobDescription)) {
		if (commonWords.has(key)) continue;
		const existing = terms.get(key);
		if (existing) existing.frequency++;
		else terms.set(key, { term, frequency: 1 });
	}

	const matched: string[] = [];
	const missing: string[] = [];
	if (terms.size) {
		const visible = visibleResumeWords(resume);
		const ranked = [...terms].sort(([, a], [, b]) => b.frequency - a.frequency);
		for (const [key, { term }] of ranked.slice(0, jobKeywordLimit)) {
			(visible.has(key) ? matched : missing).push(term);
		}
	}
	return { matched, missing, total: terms.size };
}
