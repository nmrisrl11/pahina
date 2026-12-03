import { downloadJsonBackup } from "@/lib/exporters/json-exporter";
import { printExporter } from "@/lib/exporters/print-exporter";
import { resumeExportFilename, workspaceBackupFilename } from "@/lib/filename";
import { editorStore } from "@/stores/editor-store";

export function exportActiveResume() {
	const resume = editorStore.getState().getActiveResume();
	if (resume) downloadJsonBackup([resume], resumeExportFilename(resume, "json"));
}

export async function exportWorkspace() {
	const resumes = await editorStore.getState().getWorkspaceBackupResumes();
	downloadJsonBackup(resumes, workspaceBackupFilename());
}

export async function printActiveResume() {
	const resume = editorStore.getState().getActiveResume();
	if (resume && document.querySelector('[data-resume-sheet="true"]')) {
		await printExporter.export(resume, { filename: resumeExportFilename(resume, "pdf") });
	}
}
