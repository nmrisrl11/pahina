import type { AtsPageEstimate } from "@/lib/ats-checker";

type BlockKind = "heading" | "entry" | "flow";
type Position = { top: number; bottom: number };
export type PaginationBlock = Position & { kind: BlockKind };
export type PageBreak = { offset: number; beforeBlock: number | null };
export type PreviewPagination = AtsPageEstimate & {
	breaks: PageBreak[];
	marginTop: number;
	paperHeight: number;
};

const roundingAllowance = 0.5;

export function estimatePageBreaks(
	blocks: readonly PaginationBlock[],
	pageHeight: number,
	lineHeight: number,
): PageBreak[] {
	if (pageHeight <= 0) return [];
	let pageStart = 0;
	const breaks: PageBreak[] = [];

	for (const [index, block] of blocks.entries()) {
		const next = blocks[index + 1];
		let keepThrough = block.bottom;
		if (block.kind === "heading" && next) {
			const keepEntry = next.kind === "entry" && next.bottom - block.top <= pageHeight;
			keepThrough = keepEntry ? next.bottom : Math.min(next.bottom, next.top + 2 * lineHeight);
		}

		if (
			block.kind !== "flow" &&
			block.top > pageStart + roundingAllowance &&
			keepThrough > pageStart + pageHeight + roundingAllowance &&
			keepThrough - block.top <= pageHeight + roundingAllowance
		) {
			pageStart = block.top;
			breaks.push({ offset: pageStart, beforeBlock: index });
		}

		while (block.bottom > pageStart + pageHeight + roundingAllowance) {
			const limit = pageStart + pageHeight;
			const startsOnNextPage = block.top >= limit && block.top > pageStart;
			pageStart = startsOnNextPage ? block.top : limit;
			breaks.push({ offset: pageStart, beforeBlock: startsOnNextPage ? index : null });
		}
	}

	return breaks;
}

function countTrailingLines(
	elements: HTMLElement[],
	boundary: number,
	scale: number,
	lineHeight: number,
) {
	const range = document.createRange();
	const centers: number[] = [];

	for (const element of elements) {
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (!node.textContent?.trim()) continue;
			range.selectNodeContents(node);

			for (const rect of range.getClientRects()) {
				const center = (rect.top + rect.bottom) / 2;
				if (
					rect.height === 0 ||
					center < boundary ||
					centers.some((y) => Math.abs(y - center) < lineHeight * scale * 0.45)
				)
					continue;
				centers.push(center);
				if (centers.length > 2) return undefined;
			}
		}
	}
	return centers.length || undefined;
}

export function measurePagination(sheet: HTMLElement): PreviewPagination {
	// Screen-only offsets must not enter the measurements used by either PDF path.
	sheet.setAttribute("data-resume-measuring", "");
	try {
		return measureUnpaginatedSheet(sheet);
	} finally {
		sheet.removeAttribute("data-resume-measuring");
	}
}

export function measurePageStarts(sheet: HTMLElement) {
	return measurePagination(sheet).breaks.map(({ beforeBlock }) => beforeBlock);
}

function measureUnpaginatedSheet(sheet: HTMLElement): PreviewPagination {
	const style = getComputedStyle(sheet);
	const paperHeight = Number.parseFloat(style.minHeight);
	const paddingTop = Number.parseFloat(style.paddingTop);
	const paddingBottom = Number.parseFloat(style.paddingBottom);
	const lineHeight = Number.parseFloat(style.lineHeight);
	const sheetRect = sheet.getBoundingClientRect();
	const scale = sheetRect.width / Number.parseFloat(style.width);

	if (sheetRect.height / scale <= paperHeight + roundingAllowance)
		return { pageCount: 1, breaks: [], marginTop: paddingTop, paperHeight };

	const origin = sheetRect.top + paddingTop * scale;
	const entries = Array.from(
		sheet.querySelectorAll<HTMLElement>("[data-resume-block]"),
		(element) => {
			const rect = element.getBoundingClientRect();
			const kind = element.dataset.resumeBlock as BlockKind;
			return {
				element,
				kind,
				top: (rect.top - origin) / scale,
				bottom: (rect.bottom - origin) / scale,
			};
		},
	);
	const breaks = estimatePageBreaks(entries, paperHeight - paddingTop - paddingBottom, lineHeight);
	const lastBreak = breaks.at(-1)?.offset;
	let lastPageLineCount: number | undefined;
	if (lastBreak !== undefined && (entries.at(-1)?.bottom ?? 0) - lastBreak <= lineHeight * 4) {
		const trailing = entries
			.filter(({ bottom }) => bottom > lastBreak)
			.map(({ element }) => element);
		lastPageLineCount = countTrailingLines(
			trailing,
			origin + lastBreak * scale - roundingAllowance,
			scale,
			lineHeight,
		);
	}

	return {
		pageCount: breaks.length + 1,
		breaks: breaks.map(({ offset, beforeBlock }) => ({ offset: paddingTop + offset, beforeBlock })),
		lastPageLineCount,
		marginTop: paddingTop,
		paperHeight,
	};
}
