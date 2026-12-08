import { downloadBlob } from "@/lib/exporters/download";
import type { ResumeFileExporter } from "@/lib/exporters/types";
import { buildResumeDocument } from "@/lib/resume-document";
import { stripInlineBold } from "@/lib/resume-text";
import type { ResumeContent } from "@/schemas/resume-schema";

function linkText(text: string, href: string) {
	return href === `mailto:${text}` || href === text ? text : `${text} (${href})`;
}

export function serializeResumeText(resume: ResumeContent) {
	const { name, headline, contact, sections } = buildResumeDocument(resume);
	const header = [
		name,
		headline,
		...contact.map(({ text, href }) => (href ? linkText(text, href) : text)),
	]
		.filter(Boolean)
		.join("\n");
	const blocks = sections.map((section) => {
		if (section.kind === "summary") return `${section.title}\n${section.text}`;
		if (section.kind === "skills") {
			const groups = section.groups.map(({ category, items }) =>
				[category, items].filter(Boolean).join(": "),
			);
			return [section.title, ...groups].join("\n");
		}
		const entries = section.entries.map(({ heading, details, link, body, bullets }) =>
			[
				heading,
				details,
				link && linkText(link.text, link.href),
				body,
				...(bullets?.map(
					({ text }) => `- ${stripInlineBold(text.trim()).replace(/\r\n?|\n/gu, "\n  ")}`,
				) ?? []),
			]
				.filter(Boolean)
				.join("\n"),
		);
		return `${section.title}\n${entries.join("\n\n")}`;
	});
	const text = [header, ...blocks].filter(Boolean).join("\n\n");
	return text ? text.replace(/\r\n?/gu, "\n") + "\n" : "";
}

async function createBlob(resume: ResumeContent) {
	return new Blob([serializeResumeText(resume)], { type: "text/plain;charset=utf-8" });
}

export const textExporter: ResumeFileExporter = {
	id: "text",
	label: "Plain text (.txt)",
	createBlob,
	async export(resume, { filename }) {
		downloadBlob(await createBlob(resume), filename);
	},
};
