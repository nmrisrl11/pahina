import { downloadBlob } from "@/lib/exporters/download";
import type { ResumeFileExporter } from "@/lib/exporters/types";
import { buildResumeDocument, documentHeader, type DocumentLink } from "@/lib/resume-document";
import { splitInlineBold } from "@/lib/resume-text";
import type { ResumeContent } from "@/schemas/resume-schema";

function escapeInline(text: string) {
	return text.replace(/[\\`*_[\]~#<>&|]/gu, "\\$&");
}

function inline(text: string) {
	return escapeInline(text.trim().replace(/\s+/gu, " "));
}

function link({ text, href }: DocumentLink) {
	const destination = href
		.replace(/[<>]/gu, (character) => encodeURIComponent(character))
		.replace(/[()&]/gu, "\\$&");
	return `[${inline(text)}](${destination})`;
}

function bulletText(text: string) {
	return splitInlineBold(text)
		.map((part, index) => {
			const escaped = escapeInline(part);
			if (index % 2 === 0) return escaped;
			return escaped
				.split("\n")
				.map((line) => {
					const trimmed = line.trim();
					return trimmed ? line.replace(trimmed, () => `**${trimmed}**`) : line;
				})
				.join("\n");
		})
		.join("");
}

function paragraphs(text: string, format = escapeInline) {
	return format(text.trim().replace(/\r\n?/gu, "\n"))
		.split(/\n(?:[^\S\n]*\n)+/u)
		.map((paragraph) =>
			paragraph
				.split("\n")
				.map((line) =>
					line
						.trim()
						.replace(/^(\d{1,9})([.)])(?=\s|$)/u, "$1\\$2")
						.replace(/^(?:[+-](?=\s|$)|-(?=(?:[ \t]*-){2,}$)|=(?==*$))/u, "\\$&"),
				)
				.join("  \n"),
		)
		.join("\n\n");
}

function markdownHeader({ name, headline, contact }: ReturnType<typeof documentHeader>) {
	return [
		name && `# ${inline(name)}`,
		headline && inline(headline),
		contact.map(({ text, href }) => (href ? link({ text, href }) : inline(text))).join("  \n"),
	];
}

export function serializeCoverLetterMarkdown(resume: ResumeContent, text: string) {
	return (
		[...markdownHeader(documentHeader(resume.basics)), paragraphs(text)]
			.filter(Boolean)
			.join("\n\n") + "\n"
	);
}

export function serializeResumeMarkdown(resume: ResumeContent) {
	const content = buildResumeDocument(resume);
	const header = markdownHeader(content);
	const blocks = content.sections.map((section) => {
		const heading = `## ${inline(section.title)}`;
		if (section.kind === "summary") return `${heading}\n\n${paragraphs(section.text)}`;
		if (section.kind === "skills") {
			const groups = section.groups.map(({ category, items }) =>
				[category && `**${inline(category)}**`, inline(items)].filter(Boolean).join(": "),
			);
			return `${heading}\n\n${groups.join("  \n")}`;
		}
		const entries = section.entries.map((entry) => {
			const bullets = entry.bullets?.map(
				({ text }) => `- ${paragraphs(text, bulletText).replace(/\n(?=[^\n])/gu, "\n  ")}`,
			);
			return [
				entry.heading && `### ${inline(entry.heading)}`,
				entry.details && inline(entry.details),
				entry.link && link(entry.link),
				entry.body && paragraphs(entry.body),
				bullets?.join("\n"),
			]
				.filter(Boolean)
				.join("\n\n");
		});
		return [heading, ...entries].join("\n\n");
	});
	const markdown = [...header, ...blocks].filter(Boolean).join("\n\n");
	return markdown ? `${markdown}\n` : "";
}

async function createBlob(resume: ResumeContent) {
	return new Blob([serializeResumeMarkdown(resume)], { type: "text/markdown;charset=utf-8" });
}

export const markdownExporter: ResumeFileExporter = {
	createBlob,
	async export(resume, { filename }) {
		downloadBlob(await createBlob(resume), filename);
	},
};
