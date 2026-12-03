import { z } from "zod";
import { resumeDocumentSchema, type ResumeDocument } from "@/schemas/resume-schema";

export const backupEnvelopeSchema = z.strictObject({
	app: z.literal("pahina"),
	exportVersion: z.literal(1),
	exportedAt: z.iso.datetime(),
	resumes: z.array(resumeDocumentSchema),
});

export type BackupEnvelope = z.infer<typeof backupEnvelopeSchema>;

export type BackupParseResult =
	| { success: true; data: ResumeDocument[] }
	| { success: false; issues: { path: string; message: string }[] };

export function parseBackupJson(json: string): BackupParseResult {
	let input: unknown;
	try {
		input = JSON.parse(json);
	} catch {
		return { success: false, issues: [{ path: "", message: "The file contains invalid JSON." }] };
	}

	const isEnvelope =
		input !== null &&
		typeof input === "object" &&
		("app" in input || "exportVersion" in input || "exportedAt" in input || "resumes" in input);
	const parsed = isEnvelope
		? backupEnvelopeSchema.safeParse(input)
		: resumeDocumentSchema.safeParse(input);

	if (!parsed.success) {
		return {
			success: false,
			issues: parsed.error.issues.map(({ path, message }) => ({ path: path.join("."), message })),
		};
	}

	return { success: true, data: "resumes" in parsed.data ? parsed.data.resumes : [parsed.data] };
}
