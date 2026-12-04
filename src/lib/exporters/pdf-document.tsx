import {
	Document,
	H1,
	H2,
	H3,
	Link,
	ListItem,
	Page,
	Strong,
	Text,
	UnorderedList,
	View,
	type FontRegistration,
	type Style,
} from "@formepdf/react";
import type { buildResumeDocument, DocumentEntry } from "@/lib/resume-document";
import { splitInlineBold } from "@/lib/resume-text";
import type { ResumeAppearance } from "@/schemas/resume-schema";

export type PdfRequest = {
	content: ReturnType<typeof buildResumeDocument>;
	appearance: ResumeAppearance;
};

export type PdfWorkerResult = { pdf: ArrayBuffer | null };

const density = {
	compact: { fontSize: 9.25, lineHeight: 1.42, sectionGap: 9, entryGap: 4 },
	balanced: { fontSize: 9.75, lineHeight: 1.5, sectionGap: 12, entryGap: 6 },
	airy: { fontSize: 10.25, lineHeight: 1.56, sectionGap: 15, entryGap: 8 },
};
const margins = { narrow: [12, 14], standard: [15, 16], wide: [18, 20] } as const;
const pointsPerMillimeter = 72 / 25.4;
const linkStyle = { color: "#3f3f46", textDecoration: "underline" } as const;
const cjk =
	/[\u3000-\u303f\uff00-\uffef\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]/gu;

export function getCjkCodePoints(text: string) {
	const points = new Set<number>();
	for (const [letter] of text.matchAll(cjk)) points.add(letter.codePointAt(0)!);
	return points;
}

function entryView(
	entry: DocumentEntry,
	heading: Style,
	metadata: Style,
	gap: number,
	canStayOnPage: boolean,
	bulletWidth: number,
) {
	const { id, heading: title, details, link, body, bullets } = entry;
	return (
		<View key={id} wrap={!canStayOnPage} style={{ marginTop: gap }}>
			{title && <H3 style={heading}>{title}</H3>}
			{details && <Text style={metadata}>{details}</Text>}
			{link && (
				<Text style={metadata}>
					<Link href={link.href} style={linkStyle}>
						{link.text}
					</Link>
				</Text>
			)}
			{body && <Text style={{ marginTop: title || details || link ? 2 : 0 }}>{body}</Text>}
			{bullets && bullets.length > 0 && (
				<UnorderedList style={{ marginTop: 2, marginBottom: 0 }}>
					{bullets.map(({ id, text }) => (
						<ListItem key={id}>
							<Text style={{ width: bulletWidth }}>
								{splitInlineBold(text.trim()).map((part, i) =>
									i % 2 === 1 ? (
										<Strong key={i} style={{ fontWeight: 700 }}>
											{part}
										</Strong>
									) : (
										part
									),
								)}
							</Text>
						</ListItem>
					))}
				</UnorderedList>
			)}
		</View>
	);
}

export function createPdfDocument(
	{ content, appearance }: PdfRequest,
	fonts: FontRegistration[],
	fallbackFamilies: string[],
) {
	const { name, headline, contact, sections } = content;
	const { fontSize, lineHeight, sectionGap, entryGap } = density[appearance.density];
	const [y, x] = margins[appearance.margin].map((mm) => mm * pointsPerMillimeter);
	const letter = appearance.paperSize === "letter";
	const width = (letter ? 612 : 595.28) - 2 * x;
	const height = (letter ? 792 : 841.89) - 2 * y;
	// Forme's marker gutter supplies the bullet indent. Use the same text width for measuring and drawing.
	const bulletWidth = width - (fontSize * 0.6 + 6);
	// Reserve room for headings and bullets when deciding whether a large block can stay together.
	const charactersPerLine = Math.floor((width - 16) / fontSize);
	const linesPerBlock = Math.floor((height - 2 * sectionGap) / (fontSize * lineHeight + 3));
	const canStayOnPage = (...parts: (string | undefined)[]) => {
		const lines = parts.reduce((total, text) => {
			if (!text) return total;
			return text.split("\n").reduce((count, line) => {
				return count + Math.max(1, Math.ceil(line.length / charactersPerLine));
			}, total);
		}, 0);
		return lines <= linesPerBlock;
	};
	const bodyFamily = ["Liberation Sans", ...fallbackFamilies].join(", ");
	const headingFamily =
		appearance.preset === "editorial-serif"
			? ["Liberation Serif", ...fallbackFamilies].join(", ")
			: bodyFamily;
	const heading: Style = {
		fontFamily: headingFamily,
		fontWeight: 700,
		fontSize,
		lineHeight: 1.22,
		marginTop: 0,
		marginBottom: 0,
	};
	const metadata: Style = { fontSize: fontSize * 0.92, color: "#52525b", marginTop: 1.5 };
	const hasHeader = Boolean(name || headline || contact.length);

	return (
		<Document
			title={name || "Resume"}
			creator="Pahina"
			fonts={fonts}
			tagged
			style={{ fontFamily: bodyFamily, fontSize, lineHeight, color: "#111111" }}
		>
			<Page size={letter ? "Letter" : "A4"} margin={{ top: y, right: x, bottom: y, left: x }}>
				{hasHeader && (
					<View wrap={!canStayOnPage(name, headline, contact.map(({ text }) => text).join(" · "))}>
						{name && <H1 style={{ ...heading, fontSize: 25 }}>{name}</H1>}
						{headline && <Text style={{ fontWeight: 700, marginTop: 2 }}>{headline}</Text>}
						{contact.length > 0 && (
							<Text style={{ ...metadata, marginTop: 4 }}>
								{contact.flatMap(({ key, text, href }, i) => [
									i ? " · " : "",
									href ? (
										<Link key={key} href={href} style={linkStyle}>
											{text}
										</Link>
									) : (
										text
									),
								])}
							</Text>
						)}
					</View>
				)}
				{sections.map((section, index) => {
					let items;
					switch (section.kind) {
						case "summary":
							items = [
								{
									canStay: canStayOnPage(section.text),
									node: <Text key={section.id}>{section.text}</Text>,
								},
							];
							break;
						case "skills":
							items = section.groups.map(({ id, category, items }, i) => ({
								canStay: canStayOnPage(category, items),
								node: (
									<Text key={id} style={{ marginTop: i ? entryGap : 0 }}>
										{category && (
											<Strong>
												{category}
												{items ? ": " : ""}
											</Strong>
										)}
										{items}
									</Text>
								),
							}));
							break;
						case "entries":
							items = section.entries.map((entry, i) => {
								const canStay = canStayOnPage(
									entry.heading,
									entry.details,
									entry.link?.text,
									entry.body,
									...(entry.bullets?.map(({ text }) => text) ?? []),
								);
								return {
									canStay,
									node: entryView(entry, heading, metadata, i ? entryGap : 0, canStay, bulletWidth),
								};
							});
							break;
					}
					const [first, ...rest] = items;
					return (
						<View key={section.id} style={{ marginTop: index || hasHeader ? sectionGap : 0 }}>
							<View wrap={!first?.canStay}>
								<View
									style={{
										marginBottom: 4,
										paddingBottom: 2.5,
										borderBottomWidth: 0.75,
										borderColor: "#e4e4e7",
									}}
								>
									<H2 style={{ ...heading, fontSize: 11 }}>{section.title}</H2>
								</View>
								{first?.node}
							</View>
							{rest.map(({ node }) => node)}
						</View>
					);
				})}
			</Page>
		</Document>
	);
}

export function requireReadablePdf(result: {
	pdf: Uint8Array;
	warnings?: readonly string[];
}): ArrayBuffer {
	if (result.warnings?.length || result.pdf.length === 0) {
		throw new Error("The PDF renderer returned incomplete output.");
	}
	return Uint8Array.from(result.pdf).buffer;
}
