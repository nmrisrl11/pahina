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

export interface ResumeFileOptions {
	pageBreaks?: ExportOptions["pageBreaks"];
	signal?: AbortSignal;
}

export interface ResumeFileExporter extends ResumeExporter {
	createBlob(resume: ResumeDocument, options?: ResumeFileOptions): Promise<Blob>;
	openSession?(): Pick<ResumeFileExporter, "createBlob"> & { close(): void };
}

export class PdfPageBreakError extends Error {
	constructor() {
		super(
			"Download PDF couldn’t match the preview page breaks. Use Print / save as PDF for this resume.",
		);
	}
}
