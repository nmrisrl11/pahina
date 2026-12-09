import type { ResumeContent } from "@/schemas/resume-schema";

const maxStemLength = 120;
const resumeSuffix = " - Resume";

export function sanitizeExportStem(input: string): string {
	const cleaned = input
		.replace(/[<>:"/\\|?*\p{Cc}]/gu, " ")
		.replace(/\s+/gu, " ")
		.trim()
		.replace(/^\.+|[. ]+$/gu, "");
	const stem = Array.from(cleaned)
		.slice(0, maxStemLength)
		.join("")
		.replace(/[. ]+$/gu, "");
	return /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(stem) ? "_" + stem : stem;
}

export function resumeExportFilename(
	resume: Pick<ResumeContent, "basics" | "title">,
	extension: "pdf" | "json" | "docx" | "txt" | "md",
): string {
	const name = sanitizeExportStem(resume.basics.fullName);
	const namePrefix = Array.from(name)
		.slice(0, maxStemLength - resumeSuffix.length)
		.join("")
		.trimEnd();
	const stem = namePrefix
		? namePrefix + resumeSuffix
		: sanitizeExportStem(resume.title) || "Resume";
	return `${stem}.${extension}`;
}

export function workspaceBackupFilename(date = new Date()): string {
	return `Pahina Backup - ${date.toISOString().slice(0, 10)}.json`;
}
