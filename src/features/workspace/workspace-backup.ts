import { resumeSnapshotRepository } from "@/db/repositories/resume-snapshot-repository";
import { downloadJsonBackup } from "@/lib/exporters/json-exporter";
import { resumeExportFilename, workspaceBackupFilename } from "@/lib/filename";
import { editorStore } from "@/stores/editor-store";

export function exportActiveDraft(): void {
	const resume = editorStore.getState().getActiveResume();
	if (resume) downloadJsonBackup([resume], resumeExportFilename(resume, "json"));
}

export async function exportActiveResume() {
	const resume = editorStore.getState().getActiveResume();
	if (!resume) return false;
	const snapshots = await resumeSnapshotRepository.list(resume.id);
	downloadJsonBackup([resume], resumeExportFilename(resume, "json"), snapshots);
	return true;
}

export async function exportWorkspace() {
	const { resumes, snapshots } = await editorStore.getState().getWorkspaceBackup();
	downloadJsonBackup(resumes, workspaceBackupFilename(), snapshots);
}
