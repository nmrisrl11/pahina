import { downloadJsonBackup } from "@/lib/exporters/json-exporter";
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
