import { sanitizeExportStem } from "@/lib/filename";
import { downloadBlob } from "@/lib/exporters/download";
import {
	backupEnvelopeSchema,
	parseBackupJson,
	snapshotBackupSchema,
	type BackupParseResult,
} from "@/schemas/backup-schema";
import type { ResumeDocument } from "@/schemas/resume-schema";
import type { ResumeSnapshot } from "@/schemas/resume-snapshot-schema";

export function serializeJsonBackup(
	resumes: readonly ResumeDocument[],
	exportedAt = new Date(),
	snapshots: readonly ResumeSnapshot[] = [],
): string {
	const backup = { app: "pahina", exportedAt: exportedAt.toISOString(), resumes };
	const envelope = snapshots.length
		? snapshotBackupSchema.parse({ ...backup, exportVersion: 2, snapshots })
		: backupEnvelopeSchema.parse({ ...backup, exportVersion: 1 });
	return JSON.stringify(envelope, null, 2) + "\n";
}

export async function readJsonBackup(file: Pick<Blob, "text">): Promise<BackupParseResult> {
	try {
		return parseBackupJson(await file.text(), { includeSnapshots: true });
	} catch {
		return { success: false, issues: [{ path: "", message: "Could not read the backup file." }] };
	}
}

export function downloadJsonBackup(
	resumes: readonly ResumeDocument[],
	filename: string,
	snapshots?: readonly ResumeSnapshot[],
): void {
	downloadBlob(
		createJsonBackupBlob(resumes, undefined, snapshots),
		(sanitizeExportStem(filename.replace(/\.json$/iu, "")) || "Pahina Backup") + ".json",
	);
}

export function createJsonBackupBlob(
	resumes: readonly ResumeDocument[],
	exportedAt?: Date,
	snapshots?: readonly ResumeSnapshot[],
) {
	return new Blob([serializeJsonBackup(resumes, exportedAt, snapshots)], {
		type: "application/json",
	});
}
