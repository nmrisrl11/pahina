import { z } from "zod";
import { resumeDocumentSchema, truncateResumeTitle } from "@/schemas/resume-schema";

export const snapshotNameMinimum = 3;
export const snapshotNameLimit = 80;
const savedSnapshotNameSchema = z
	.string()
	.trim()
	.min(1, "Enter a snapshot name.")
	.refine((name) => truncateResumeTitle(name, snapshotNameLimit) === name, {
		message: `Use ${snapshotNameLimit} characters or fewer.`,
	});

export const snapshotNameSchema = savedSnapshotNameSchema.refine(
	(name) => !name || truncateResumeTitle(name, snapshotNameMinimum - 1) !== name,
	{ message: `Use at least ${snapshotNameMinimum} characters.` },
);

export const resumeSnapshotSchema = z.strictObject({
	id: z.uuid(),
	resumeId: z.uuid(),
	name: savedSnapshotNameSchema,
	createdAt: z.number().int().nonnegative(),
	resume: resumeDocumentSchema,
});

export type ResumeSnapshot = z.infer<typeof resumeSnapshotSchema>;
