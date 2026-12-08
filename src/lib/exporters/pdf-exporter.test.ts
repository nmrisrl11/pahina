import { fileURLToPath } from "node:url";
import { renderDocumentWithLayout } from "@formepdf/core";
import { findElements, getTextLines, isNodeType } from "@formepdf/core/layout";
import { afterEach, expect, it, vi } from "vitest";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import { getCjkSubsets } from "@/lib/exporters/pdf-cjk-fonts";
import {
	createPdfDocument,
	getCjkCodePoints,
	requireReadablePdf,
	type PdfRequest,
	type PdfWorkerResult,
} from "@/lib/exporters/pdf-document";
import { pdfExporter } from "@/lib/exporters/pdf-exporter";
import { buildResumeDocument } from "@/lib/resume-document";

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

it("places the next role below the wrapped final bullet in a tagged PDF", async () => {
	const resume = createBlankResume();
	resume.appearance = {
		paperSize: "a4",
		preset: "modern-sans",
		density: "compact",
		margin: "narrow",
	};
	const role = {
		company: "Example Studio",
		startDate: "2022",
		endDate: "2024",
		employmentType: "",
		location: "",
		visible: true,
	};
	resume.experience = [
		{
			...role,
			id: "role-1",
			role: "Implementation Engineer",
			bullets: [
				{
					id: "bullet-1",
					text: `Reviewed release notes and shared weekly reports: ${"Q ".repeat(27)}published.`,
					visible: true,
				},
			],
		},
		{ ...role, id: "role-2", role: "Support Engineer", bullets: [] },
	];
	const fonts = [
		{
			family: "Liberation Sans",
			fontWeight: 400,
			src: fileURLToPath(new URL("./fonts/liberation-sans-regular.ttf", import.meta.url)),
		},
		{
			family: "Liberation Sans",
			fontWeight: 700,
			src: fileURLToPath(new URL("./fonts/liberation-sans-bold.ttf", import.meta.url)),
		},
	];
	const { layout, warnings } = await renderDocumentWithLayout(
		createPdfDocument(
			{ content: buildResumeDocument(resume), appearance: resume.appearance },
			fonts,
			[],
		),
		{ auditContent: true },
	);

	expect(warnings).toEqual([]);
	expect(layout.pages).toHaveLength(1);
	const [list] = findElements(layout, isNodeType("List"));
	const [, nextHeading] = findElements(layout, isNodeType("H3"));
	const lastLine = getTextLines(list).at(-1)!;
	expect(lastLine.textContent?.trim()).toBe("published.");
	expect(nextHeading.y).toBeGreaterThanOrEqual(lastLine.y + lastLine.height);
});

it.each([
	{ before: 2, firstLine: "Skills", reordered: false },
	{ before: 4, firstLine: "Backend: PostgreSQL", reordered: false },
	{ before: 3, firstLine: "Summary", reordered: true },
])(
	"starts a new PDF page at the preview’s selected block ($firstLine)",
	async ({ before, firstLine, reordered }) => {
		const resume = createBlankResume();
		resume.summary = "Builds accessible web applications.";
		resume.skills = [
			{ id: "frontend", visible: true, category: "Frontend", items: ["React", "TypeScript"] },
			{ id: "backend", visible: true, category: "Backend", items: ["PostgreSQL"] },
		];
		if (reordered) {
			const [summary, experience, skills, education] = resume.sectionOrder;
			resume.sectionOrder = [skills, summary, experience, education];
		}
		const { layout, warnings } = await renderDocumentWithLayout(
			createPdfDocument(
				{
					content: buildResumeDocument(resume),
					appearance: resume.appearance,
					pageBreaks: [before],
				},
				[],
				[],
			),
			{ auditContent: true },
		);

		expect(warnings).toEqual([]);
		expect(layout.pages).toHaveLength(2);
		const [secondPageStart] = findElements(layout.pages[1], isNodeType("TextLine"));
		expect(secondPageStart.textContent).toBe(firstLine);
	},
);

it("offers browser print when the preview breaks inside a block", async () => {
	const worker = vi.fn();
	vi.stubGlobal("Worker", worker);
	await expect(
		pdfExporter.export(createBlankResume(), { filename: "Resume.pdf", pageBreaks: [null] }),
	).rejects.toThrow("couldn’t match the preview page breaks");
	expect(worker).not.toHaveBeenCalled();
});

it.each(["success", "failure", "page mismatch", "timeout"] as const)(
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
						this.onmessage?.({ data: { pdf, pageMismatch: outcome === "page mismatch" } });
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
		const exporting = pdfExporter.export(resume, { filename: "Resume.pdf", pageBreaks: [2] });

		if (outcome === "success") {
			await exporting;
			expect(create.mock.calls[0][0]).toMatchObject({ type: "application/pdf", size: 42 });
			expect(link).toMatchObject({ href: "blob:resume", download: "Resume.pdf" });
			expect(link.click).toHaveBeenCalledOnce();
			await vi.advanceTimersByTimeAsync(1_000);
			expect(revoke).toHaveBeenCalledWith("blob:resume");
		} else {
			const rejected = expect(exporting).rejects.toThrow(
				outcome === "page mismatch"
					? "couldn’t match the preview page breaks. Use Print / save as PDF"
					: "Use Print / save as PDF",
			);
			if (outcome === "timeout") await vi.advanceTimersByTimeAsync(60_000);
			await rejected;
			expect(create).not.toHaveBeenCalled();
		}
		expect(send).toHaveBeenCalledOnce();
		expect(send.mock.calls[0][0].pageBreaks).toEqual([2]);
		expect(JSON.stringify(send.mock.calls[0][0])).not.toContain("Harborfield Studio");
		expect(terminate).toHaveBeenCalledOnce();
		expect(vi.getTimerCount()).toBe(0);
	},
);

it("reuses the batch PDF worker until cancellation and clears the pending render timer", async () => {
	vi.useFakeTimers();
	const start = vi.fn();
	const terminate = vi.fn();
	let sent = 0;
	vi.stubGlobal(
		"Worker",
		class {
			onmessage?: (event: { data: PdfWorkerResult }) => void;
			terminate = terminate;

			constructor() {
				start();
			}

			postMessage() {
				sent += 1;
				if (sent < 3) this.onmessage?.({ data: { pdf: new ArrayBuffer(10) } });
			}
		},
	);
	const session = pdfExporter.openSession!();
	const resume = createBlankResume();
	await session.createBlob(resume);
	await session.createBlob(resume);
	const controller = new AbortController();
	const pending = session.createBlob(resume, { signal: controller.signal });
	controller.abort();
	await expect(pending).rejects.toMatchObject({ name: "AbortError" });
	session.close();
	expect(start).toHaveBeenCalledOnce();
	expect(terminate).toHaveBeenCalledOnce();
	expect(sent).toBe(3);
	expect(vi.getTimerCount()).toBe(0);
});
