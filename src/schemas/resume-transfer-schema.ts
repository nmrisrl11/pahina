import { z } from "zod";
import { resumeDocumentSchema } from "@/schemas/resume-schema";

export const transferResumeLimit = 60;

export const transferResumesSchema = z
	.array(resumeDocumentSchema)
	.min(1, "Select at least one resume.")
	.max(transferResumeLimit, `Select up to ${transferResumeLimit} resumes per transfer.`)
	.refine((resumes) => new Set(resumes.map(({ id }) => id)).size === resumes.length, {
		message: "The transfer contains duplicate resume IDs.",
	});
