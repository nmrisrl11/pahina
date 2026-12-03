import { z } from "zod";

export const jobDescriptionSchema = z
	.string()
	.max(20000, "Use a job description of 20,000 characters or fewer.")
	.trim()
	.min(1, "Paste a job description to compare.");
