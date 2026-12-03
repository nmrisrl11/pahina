import { describe, expect, it } from "vitest";
import { estimatePageBreaks, type PaginationBlock } from "@/features/preview/pagination";

function block(kind: PaginationBlock["kind"], top: number, bottom: number): PaginationBlock {
	return { kind, top, bottom };
}

describe("preview page estimates", () => {
	it("leaves content that reaches the printable limit on the same page", () => {
		expect(estimatePageBreaks([block("entry", 0, 100)], 100, 10)).toEqual([]);
	});

	it("keeps a heading with the following entry when both fit on a fresh page", () => {
		const blocks = [
			block("entry", 0, 76),
			block("heading", 80, 90),
			block("entry", 94, 118),
			block("entry", 126, 177),
		];
		expect(estimatePageBreaks(blocks, 100, 10)).toEqual([80]);
	});

	it("moves a role as a unit across an otherwise unused part of the page", () => {
		expect(estimatePageBreaks([block("entry", 0, 88), block("entry", 92, 130)], 100, 10)).toEqual([
			92,
		]);
	});

	it("allows oversized entries and paragraphs to flow across multiple pages", () => {
		const blocks = [block("heading", 0, 12), block("entry", 16, 255), block("flow", 258, 319)];
		expect(estimatePageBreaks(blocks, 100, 10)).toEqual([100, 200, 300]);
	});

	it("keeps a heading with the start of a long paragraph", () => {
		const blocks = [block("entry", 0, 80), block("heading", 84, 96), block("flow", 99, 200)];
		expect(estimatePageBreaks(blocks, 100, 10)).toEqual([84, 184]);
	});
});
