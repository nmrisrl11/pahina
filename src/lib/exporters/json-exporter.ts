import { sanitizeExportStem } from "@/lib/filename";
import {
	backupEnvelopeSchema,
	parseBackupJson,
	type BackupParseResult,
} from "@/schemas/backup-schema";
import type { ResumeDocument } from "@/schemas/resume-schema";

export function serializeJsonBackup(
	resumes: readonly ResumeDocument[],
	exportedAt = new Date(),
): string {
	const envelope = backupEnvelopeSchema.parse({
		app: "pahina",
		exportVersion: 1,
		exportedAt: exportedAt.toISOString(),
		resumes,
	});
	return JSON.stringify(envelope, null, 2) + "\n";
}

export async function readJsonBackup(file: Pick<Blob, "text">): Promise<BackupParseResult> {
	try {
		return parseBackupJson(await file.text());
	} catch {
		return { success: false, issues: [{ path: "", message: "Could not read the backup file." }] };
	}
}

export function downloadJsonBackup(resumes: readonly ResumeDocument[], filename: string): void {
	const backup = new Blob([serializeJsonBackup(resumes)], { type: "application/json" });
	const link = document.createElement("a");
	const url = URL.createObjectURL(backup);
	try {
		link.href = url;
		link.download =
			(sanitizeExportStem(filename.replace(/\.json$/iu, "")) || "Pahina Backup") + ".json";
		document.body.append(link);
		link.click();
	} finally {
		link.remove();
		// The browser may start reading the blob after the click handler returns.
		setTimeout(() => URL.revokeObjectURL(url), 1_000);
	}
}
