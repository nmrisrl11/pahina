import { afterEach, expect, it, vi } from "vitest";
import { createSampleResume } from "@/data/sample-resume";
import { getCjkSubsets } from "@/lib/exporters/pdf-cjk-fonts";
import {
	getCjkCodePoints,
	requireReadablePdf,
	type PdfRequest,
	type PdfWorkerResult,
} from "@/lib/exporters/pdf-document";
import { pdfExporter } from "@/lib/exporters/pdf-exporter";

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

it("selects font subsets for distinct CJK characters and skips accented Latin", () => {
	expect(getCjkSubsets(getCjkCodePoints("Léa María Nguyễn — Hà Nội"))).toEqual([]);
	const sample = "第二行。";
	const points = getCjkCodePoints(`${sample} Hà Nội ${sample}`);
	expect(points).toEqual(new Set(Array.from(sample, (letter) => letter.codePointAt(0))));
	expect(getCjkSubsets(points).length).toBeGreaterThan(0);
	expect(getCjkSubsets(points).length).toBeLessThanOrEqual(points.size);
});

it("refuses to download empty output or a PDF with render warnings", () => {
	const pdf = Uint8Array.of(37, 80, 68, 70);
	expect(requireReadablePdf({ pdf })).not.toBe(pdf.buffer);
	expect(() => requireReadablePdf({ pdf: new Uint8Array() })).toThrow("incomplete output");
	expect(() => requireReadablePdf({ pdf, warnings: ["Missing glyph"] })).toThrow(
		"incomplete output",
	);
});

it.each(["success", "failure", "timeout"] as const)(
	"releases the worker and browser resources after a PDF %s",
	async (outcome) => {
		vi.useFakeTimers();
		const terminate = vi.fn();
		const send = vi.fn<(request: PdfRequest) => void>();
		vi.stubGlobal(
			"Worker",
			class {
				onmessage?: (event: { data: PdfWorkerResult }) => void;
				terminate = terminate;

				postMessage(request: PdfRequest) {
					send(request);
					if (outcome !== "timeout") {
						const pdf = outcome === "success" ? new ArrayBuffer(42) : null;
						this.onmessage?.({ data: { pdf } });
					}
				}
			},
		);
		const link = { href: "", download: "", click: vi.fn(), remove: vi.fn() };
		vi.stubGlobal("document", { createElement: () => link, body: { append: vi.fn() } });
		const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:resume");
		const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
		const resume = createSampleResume("developer");
		resume.experience[0].visible = false;
		const exporting = pdfExporter.export(resume, { filename: "Resume.pdf" });

		if (outcome === "success") {
			await exporting;
			expect(create.mock.calls[0][0]).toMatchObject({ type: "application/pdf", size: 42 });
			expect(link).toMatchObject({ href: "blob:resume", download: "Resume.pdf" });
			expect(link.click).toHaveBeenCalledOnce();
			await vi.advanceTimersByTimeAsync(1_000);
			expect(revoke).toHaveBeenCalledWith("blob:resume");
		} else {
			const rejected = expect(exporting).rejects.toThrow("Use Print / save as PDF");
			if (outcome === "timeout") await vi.advanceTimersByTimeAsync(60_000);
			await rejected;
			expect(create).not.toHaveBeenCalled();
		}
		expect(send).toHaveBeenCalledOnce();
		expect(JSON.stringify(send.mock.calls[0][0])).not.toContain("Harborfield Studio");
		expect(terminate).toHaveBeenCalledOnce();
		expect(vi.getTimerCount()).toBe(0);
	},
);
