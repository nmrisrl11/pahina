import ranges from "@fontsource-variable/noto-sans-sc/unicode.json";
import type { FontRegistration } from "@formepdf/react";
import { loadPdfFontBytes } from "@/lib/exporters/pdf-font-bytes";

const fontUrls = import.meta.glob<string>("./fonts/noto-sans-sc/*.ttf.gzip", {
	eager: true,
	import: "default",
	query: "?url",
});

export function getCjkSubsets(codePoints: ReadonlySet<number>) {
	const remaining = new Set(codePoints);
	const files: string[] = [];
	for (const [id, range] of Object.entries(ranges)) {
		if (!remaining.size) break;
		const intervals = range.split(",").map((value) =>
			value
				.trim()
				.slice(2)
				.split("-")
				.map((hex) => Number.parseInt(hex, 16)),
		);
		let needed = false;
		for (const point of remaining) {
			if (intervals.some(([start, end = start]) => point >= start && point <= end)) {
				remaining.delete(point);
				needed = true;
			}
		}
		if (needed) files.push(id.replace(/^\[|\]$/gu, ""));
	}
	return files;
}

export async function loadCjkFonts(codePoints: ReadonlySet<number>): Promise<FontRegistration[]> {
	const subsets = getCjkSubsets(codePoints);
	const fonts: FontRegistration[] = [];
	const batchSize = 8;
	for (let index = 0; index < subsets.length; index += batchSize) {
		const batch = subsets.slice(index, index + batchSize).map(async (id) => {
			const path = fontUrls[`./fonts/noto-sans-sc/noto-sans-sc-${id}-wght-normal.ttf.gzip`];
			if (!path) throw new Error("A PDF font could not be loaded.");
			return {
				family: `Pahina CJK ${id}`,
				src: await loadPdfFontBytes(new URL(path, self.location.href)),
				fontWeight: 400,
			};
		});
		fonts.push(...(await Promise.all(batch)));
	}
	return fonts;
}
