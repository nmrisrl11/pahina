import fontPackage from "@fontsource-variable/noto-sans-sc/package.json";
import ranges from "@fontsource-variable/noto-sans-sc/unicode.json";
import type { FontRegistration } from "@formepdf/react";
import { loadPdfFontBytes } from "@/lib/exporters/pdf-font-bytes";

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
			const path = `${import.meta.env.BASE_URL}pdf-fonts/${fontPackage.version}/noto-sans-sc-${id}-wght-normal.ttf.gzip`;
			const url = new URL(path, self.location.origin);
			return {
				family: `Pahina CJK ${id}`,
				src: await loadPdfFontBytes(url),
				fontWeight: 400,
			};
		});
		fonts.push(...(await Promise.all(batch)));
	}
	return fonts;
}
