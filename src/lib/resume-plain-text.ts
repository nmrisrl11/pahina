import { buildResumeDocument, documentHeader } from "@/lib/resume-document";
import { stripInlineBold } from "@/lib/resume-text";
import type { ResumeContent } from "@/schemas/resume-schema";

function linkText(text: string, href: string) {
	return href === `mailto:${text}` || href === text ? text : `${text} (${href})`;
}

function textHeader({ name, headline, contact }: ReturnType<typeof documentHeader>) {
	return [name, headline, ...contact.map(({ text, href }) => (href ? linkText(text, href) : text))]
		.filter(Boolean)
		.join("\n");
}

export function serializeCoverLetterText(resume: ResumeContent, text: string) {
	return (
		[textHeader(documentHeader(resume.basics)), text.trim()]
			.filter(Boolean)
			.join("\n\n")
			.replace(/\r\n?/gu, "\n") + "\n"
	);
}

export function serializeResumeText(resume: ResumeContent) {
	const content = buildResumeDocument(resume);
	const header = textHeader(content);
	const blocks = content.sections.map((section) => {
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
