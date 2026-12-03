import { loadResumeFonts } from "@/features/preview/resume-fonts";
import { downloadJsonBackup } from "@/lib/exporters/json-exporter";
import { printExporter } from "@/lib/exporters/print-exporter";
import { resumeExportFilename, workspaceBackupFilename } from "@/lib/filename";
import { editorStore } from "@/stores/editor-store";

let printPending = false;

export function exportActiveResume() {
	const resume = editorStore.getState().getActiveResume();
	if (resume) downloadJsonBackup([resume], resumeExportFilename(resume, "json"));
}

export async function exportWorkspace() {
	const resumes = await editorStore.getState().getWorkspaceBackupResumes();
	downloadJsonBackup(resumes, workspaceBackupFilename());
}

export type ResumeDownloadFormat = "pdf" | "docx" | "txt";

const loadExporter = {
	pdf: () => import("@/lib/exporters/pdf-exporter").then(({ pdfExporter }) => pdfExporter),
	docx: () => import("@/lib/exporters/word-exporter").then(({ wordExporter }) => wordExporter),
	txt: () => import("@/lib/exporters/text-exporter").then(({ textExporter }) => textExporter),
};

export async function downloadActiveResume(format: ResumeDownloadFormat) {
	const editor = editorStore.getState();
	const resume = editor.getActiveResume();
	if (!resume || editor.isTransitioning) return;
	const exporter = await loadExporter[format]();
	await exporter.export(resume, { filename: resumeExportFilename(resume, format) });
}

export async function printActiveResume() {
	const { draft, getActiveResume, isTransitioning } = editorStore.getState();
	const resume = getActiveResume();
	const sheet = document.querySelector<HTMLElement>('[data-resume-sheet="true"]');
	if (printPending || isTransitioning || !resume || !sheet) return;

	printPending = true;
	try {
		await loadResumeFonts(sheet, sheet.textContent ?? "");
		const current = editorStore.getState();
		if (
			!sheet.isConnected ||
			current.draft !== draft ||
			current.metadata?.id !== resume.id ||
			current.isTransitioning
		) {
			throw new Error("The active resume changed. Try exporting it again.");
		}
		await printExporter.export(resume, { filename: resumeExportFilename(resume, "pdf") });
	} finally {
		printPending = false;
	}
}
