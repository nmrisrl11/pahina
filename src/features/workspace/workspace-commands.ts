import { measurePagination } from "@/features/preview/pagination";
import { loadResumeFonts } from "@/features/preview/resume-fonts";
import { printExporter } from "@/lib/exporters/print-exporter";
import { resumeExportFilename } from "@/lib/filename";
import { loadAppFeature } from "@/lib/load-app-feature";
import { editorStore } from "@/stores/editor-store";

let printPending = false;

export type ResumeDownloadFormat = "pdf" | "docx" | "txt";

const loadExporter = {
	pdf: () => import("@/lib/exporters/pdf-exporter").then(({ pdfExporter }) => pdfExporter),
	docx: () => import("@/lib/exporters/word-exporter").then(({ wordExporter }) => wordExporter),
	txt: () => import("@/lib/exporters/text-exporter").then(({ textExporter }) => textExporter),
};

async function readPageBreaks(editor: ReturnType<typeof editorStore.getState>) {
	const sheet = document.querySelector<HTMLElement>('[data-resume-sheet="true"]');
	if (!sheet) throw new Error("Open the resume before exporting it.");
	await loadResumeFonts(sheet, sheet.textContent ?? "");
	const current = editorStore.getState();
	if (
		!sheet.isConnected ||
		current.draft !== editor.draft ||
		current.metadata?.id !== editor.metadata?.id ||
		current.isTransitioning
	) {
		throw new Error("The active resume changed. Try exporting it again.");
	}

	// The preview stays mounted but is hidden while editing on small screens.
	if (sheet.offsetWidth)
		return measurePagination(sheet).breaks.map(({ beforeBlock }) => beforeBlock);
	const copy = sheet.cloneNode(true) as HTMLElement;
	copy.setAttribute("aria-hidden", "true");
	copy.inert = true;
	Object.assign(copy.style, { position: "fixed", top: "0", left: "0", visibility: "hidden" });
	document.body.append(copy);
	try {
		return measurePagination(copy).breaks.map(({ beforeBlock }) => beforeBlock);
	} finally {
		copy.remove();
	}
}

export async function downloadActiveResume(format: ResumeDownloadFormat, onCreating: () => void) {
	const editor = editorStore.getState();
	const resume = editor.getActiveResume();
	if (!resume || editor.isTransitioning) return false;
	const exporter = await loadAppFeature(loadExporter[format]);
	const pageBreaks = format === "pdf" ? await readPageBreaks(editor) : undefined;
	onCreating();
	await exporter.export(resume, { filename: resumeExportFilename(resume, format), pageBreaks });
	return true;
}

export async function printActiveResume() {
	const editor = editorStore.getState();
	const resume = editor.getActiveResume();
	if (printPending || editor.isTransitioning || !resume) return;

	printPending = true;
	try {
		const pageBreaks = await readPageBreaks(editor);
		await printExporter.export(resume, {
			filename: resumeExportFilename(resume, "pdf"),
			pageBreaks,
		});
	} finally {
		printPending = false;
	}
}
