import {
	AlignmentType,
	BorderStyle,
	Document,
	ExternalHyperlink,
	HeadingLevel,
	Packer,
	Paragraph,
	TextRun,
	type IParagraphOptions,
	type ParagraphChild,
} from "docx";
import { downloadBlob } from "@/lib/exporters/download";
import type { ResumeFileExporter } from "@/lib/exporters/types";
import {
	buildResumeDocument,
	documentHeader,
	type DocumentEntry,
	type DocumentLink,
} from "@/lib/resume-document";
import { splitInlineBold } from "@/lib/resume-text";
import type { ResumeContent } from "@/schemas/resume-schema";

const twipsPerMillimeter = 1440 / 25.4;
const paper = { a4: { width: 11906, height: 16838 }, letter: { width: 12240, height: 15840 } };
const margins = { narrow: [12, 14], standard: [15, 16], wide: [18, 20] } as const;
const density = {
	compact: { size: 19, line: 340, sectionGap: 180, entryGap: 80 },
	balanced: { size: 20, line: 360, sectionGap: 240, entryGap: 120 },
	airy: { size: 21, line: 374, sectionGap: 300, entryGap: 160 },
};

function runs(text: string, bold = false, style?: string): TextRun[] {
	// Imported strings can contain controls that are illegal in XML 1.0.
	const clean = Array.from(text)
		.filter((letter) => {
			const value = letter.codePointAt(0) ?? 0;
			return (
				value === 9 ||
				value === 10 ||
				value === 13 ||
				(value >= 32 && value <= 0xd7ff) ||
				(value >= 0xe000 && value <= 0xfffd) ||
				value >= 0x10000
			);
		})
		.join("");
	return clean
		.split(/\r\n?|\n/gu)
		.map(
			(line, index) =>
				new TextRun({ text: line, bold: bold || undefined, style, break: index ? 1 : undefined }),
		);
}

function hyperlink(link: DocumentLink) {
	return new ExternalHyperlink({ link: link.href, children: runs(link.text, false, "Hyperlink") });
}

function copy(text: string, options?: IParagraphOptions) {
	return new Paragraph({ ...options, children: runs(text) });
}

function entryParagraphs(
	{ heading, details, link, body, bullets }: DocumentEntry,
	gap: number,
): Paragraph[] {
	const paragraphs: IParagraphOptions[] = [];
	if (heading || link) {
		const children = heading ? runs(heading) : link ? [hyperlink(link)] : [];
		paragraphs.push({ heading: HeadingLevel.HEADING_2, children, spacing: { before: gap } });
	}
	if (details) paragraphs.push({ children: runs(details) });
	if (heading && link) paragraphs.push({ children: [hyperlink(link)] });
	if (body) paragraphs.push({ children: runs(body) });
	for (const bullet of bullets ?? []) {
		const children = splitInlineBold(bullet.text.trim()).flatMap((part, index) =>
			runs(part, index % 2 === 1),
		);
		paragraphs.push({ bullet: { level: 0 }, children, keepLines: true });
	}
	return paragraphs.map(
		(options, index) => new Paragraph({ ...options, keepNext: index < paragraphs.length - 1 }),
	);
}

export function createWordDocument(resume: ResumeContent, coverLetter?: string) {
	const content =
		coverLetter === undefined
			? buildResumeDocument(resume)
			: { ...documentHeader(resume.basics), sections: [] };
	const appearance = resume.appearance;
	const classic = appearance.template === "classic";
	const alignment = classic ? AlignmentType.CENTER : undefined;
	const settings = density[appearance.density];
	const headingFont = appearance.preset === "editorial-serif" ? "Georgia" : "Arial";
	const [vertical, horizontal] = margins[appearance.margin].map((value) =>
		Math.round(value * twipsPerMillimeter),
	);
	const paragraphs: Paragraph[] = [];
	if (content.name)
		paragraphs.push(copy(content.name, { heading: HeadingLevel.TITLE, keepNext: true, alignment }));
	if (content.headline)
		paragraphs.push(
			new Paragraph({ children: runs(content.headline, true), keepNext: true, alignment }),
		);
	if (content.contact.length) {
		const children = content.contact.flatMap<ParagraphChild>(({ text, href }, index) => [
			...(index ? runs(" · ") : []),
			...(href ? [hyperlink({ text, href })] : runs(text)),
		]);
		paragraphs.push(new Paragraph({ children, keepLines: true, alignment }));
	}
	if (coverLetter) {
		const hasHeader = paragraphs.length > 0;
		for (const [index, paragraph] of coverLetter
			.replace(/\r\n?/gu, "\n")
			.split(/\n(?:[^\S\n]*\n)+/u)
			.entries()) {
			paragraphs.push(
				copy(paragraph, {
					spacing: { before: index || hasHeader ? settings.sectionGap : 0 },
				}),
			);
		}
	}
	for (const section of content.sections) {
		paragraphs.push(copy(section.title, { heading: HeadingLevel.HEADING_1 }));
		switch (section.kind) {
			case "summary":
				paragraphs.push(copy(section.text));
				break;
			case "skills":
				for (const { category, items } of section.groups) {
					paragraphs.push(
						new Paragraph({
							children: [
								...(category ? runs(category + (items ? ": " : ""), true) : []),
								...runs(items),
							],
						}),
					);
				}
				break;
			case "entries":
				for (const entry of section.entries)
					paragraphs.push(...entryParagraphs(entry, settings.entryGap));
				break;
		}
	}
	return new Document({
		title:
			coverLetter === undefined
				? content.name || "Resume"
				: [content.name, "Cover Letter"].filter(Boolean).join(" - "),
		styles: {
			default: {
				document: {
					run: { font: "Arial", color: "111111", size: settings.size },
					paragraph: { spacing: { line: settings.line, after: 0 } },
				},
				title: {
					run: { font: headingFont, size: 48, bold: true, color: "111111" },
					paragraph: { keepNext: true, spacing: { after: 40 } },
				},
				heading1: {
					run: { font: headingFont, size: 24, bold: true, color: "111111" },
					paragraph: {
						keepNext: true,
						keepLines: true,
						spacing: { before: settings.sectionGap, after: 60 },
						border: classic
							? { bottom: { style: BorderStyle.SINGLE, color: "52525B", size: 6, space: 2 } }
							: undefined,
					},
				},
				heading2: {
					run: { font: headingFont, size: settings.size, bold: true, color: "111111" },
					paragraph: { keepLines: true, spacing: { after: 0 } },
				},
			},
		},
		sections: [
			{
				properties: {
					page: {
						size: paper[appearance.paperSize],
						margin: { top: vertical, bottom: vertical, left: horizontal, right: horizontal },
					},
				},
				children: paragraphs.length ? paragraphs : [new Paragraph("")],
			},
		],
	});
}

function createBlob(resume: ResumeContent) {
	return Packer.toBlob(createWordDocument(resume));
}

export function createCoverLetterWordBlob(resume: ResumeContent, text: string) {
	return Packer.toBlob(createWordDocument(resume, text));
}

export const wordExporter: ResumeFileExporter = {
	createBlob,
	async export(resume, { filename }) {
		downloadBlob(await createBlob(resume), filename);
	},
};
