import type { ResumeDocument } from "@/schemas/resume-schema";

export interface ExportOptions {
	filename: string;
	pageBreaks?: readonly (number | null)[];
}

export interface ResumeExporter {
	readonly id: string;
	readonly label: string;
	export(resume: ResumeDocument, options: ExportOptions): Promise<void>;
}
