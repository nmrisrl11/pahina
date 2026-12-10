import { z } from "zod";
import { resumeDocumentSchema, type ResumeDocument } from "@/schemas/resume-schema";
import { resumeSnapshotSchema, type ResumeSnapshot } from "@/schemas/resume-snapshot-schema";

export const backupEnvelopeSchema = z.strictObject({
	app: z.literal("pahina"),
	exportVersion: z.literal(1),
	exportedAt: z.iso.datetime(),
	resumes: z.array(resumeDocumentSchema),
});

export const snapshotBackupContentsSchema = z
	.strictObject({ resumes: resumeDocumentSchema.array(), snapshots: resumeSnapshotSchema.array() })
	.superRefine(({ resumes, snapshots }, context) => {
		const resumeIds = new Set<string>();
		resumes.forEach(({ id }, index) => {
			if (resumeIds.has(id)) {
				context.addIssue({
					code: "custom",
					path: ["resumes", index, "id"],
					message: "Resume IDs in this backup must be unique.",
				});
			}
			resumeIds.add(id);
		});

		const snapshotIds = new Set<string>();
		snapshots.forEach((snapshot, index) => {
			if (snapshotIds.has(snapshot.id)) {
				context.addIssue({
					code: "custom",
					path: ["snapshots", index, "id"],
					message: "Snapshot IDs in this backup must be unique.",
				});
			}
			snapshotIds.add(snapshot.id);
			if (!resumeIds.has(snapshot.resumeId) || snapshot.resume.id !== snapshot.resumeId) {
				context.addIssue({
					code: "custom",
					path: ["snapshots", index, "resumeId"],
					message: "This snapshot must belong to a resume in the backup.",
				});
			}
		});
	});

export const snapshotBackupSchema = snapshotBackupContentsSchema.safeExtend({
	app: backupEnvelopeSchema.shape.app,
	exportVersion: z.literal(2),
	exportedAt: backupEnvelopeSchema.shape.exportedAt,
});

export type BackupEnvelope =
	| z.infer<typeof backupEnvelopeSchema>
	| z.infer<typeof snapshotBackupSchema>;

export type BackupParseResult =
	| { success: true; data: ResumeDocument[]; snapshots?: ResumeSnapshot[] }
	| { success: false; issues: { path: string; message: string }[] };

export function parseBackupJson(
	json: string,
	{ includeSnapshots = false } = {},
): BackupParseResult {
	let input: unknown;
	try {
		input = JSON.parse(json);
	} catch {
		return { success: false, issues: [{ path: "", message: "The file contains invalid JSON." }] };
	}

	const fields = input !== null && typeof input === "object" ? input : {};
	const isEnvelope =
		"app" in fields || "exportVersion" in fields || "exportedAt" in fields || "resumes" in fields;
	const hasSnapshots = includeSnapshots && "exportVersion" in fields && fields.exportVersion === 2;
	const parsed = isEnvelope
		? (hasSnapshots ? snapshotBackupSchema : backupEnvelopeSchema).safeParse(input)
		: resumeDocumentSchema.safeParse(input);

	if (!parsed.success) {
		return {
			success: false,
			issues: parsed.error.issues.map(({ path, message }) => ({ path: path.join("."), message })),
		};
	}

	if ("snapshots" in parsed.data) {
		return { success: true, data: parsed.data.resumes, snapshots: parsed.data.snapshots };
	}
	return { success: true, data: "resumes" in parsed.data ? parsed.data.resumes : [parsed.data] };
}
