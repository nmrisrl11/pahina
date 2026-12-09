import type { CoverLetter, ResumeContent } from "@/schemas/resume-schema";

const legacyLetterId = "00000000-0000-4000-8000-000000000001";

export function readCoverLetters(
	resume?: Pick<ResumeContent, "coverLetter" | "coverLetters"> | null,
): CoverLetter[] {
	if (resume?.coverLetters) return resume.coverLetters;
	return resume?.coverLetter
		? [{ id: legacyLetterId, title: "Cover letter", text: resume.coverLetter }]
		: [];
}

export function coverLetterLabel(letter: CoverLetter) {
	return letter.title.trim() || "Untitled letter";
}

export function describeCoverLetters(resume: ResumeContent) {
	return readCoverLetters(resume)
		.map((letter) => [coverLetterLabel(letter), letter.text.trim() || "Empty letter"].join("\n"))
		.join("\n\n");
}
