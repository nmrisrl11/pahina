import { downloadBlob } from "@/lib/exporters/download";
import type { ResumeDownloadFormat } from "@/lib/exporters/resume-download";
import { loadAppFeature } from "@/lib/load-app-feature";
import { serializeCoverLetterText } from "@/lib/resume-plain-text";
import type { ResumeDocument } from "@/schemas/resume-schema";

async function createEditableLetterBlob(
	format: Exclude<ResumeDownloadFormat, "pdf">,
	resume: ResumeDocument,
	text: string,
) {
	switch (format) {
		case "docx": {
			const { createCoverLetterWordBlob } = await loadAppFeature(
				() => import("@/lib/exporters/word-exporter"),
			);
			return createCoverLetterWordBlob(resume, text);
		}
		case "md": {
			const { serializeCoverLetterMarkdown } = await loadAppFeature(
				() => import("@/lib/exporters/markdown-exporter"),
			);
			return new Blob([serializeCoverLetterMarkdown(resume, text)], {
				type: "text/markdown;charset=utf-8",
			});
		}
		case "txt":
			return new Blob([serializeCoverLetterText(resume, text)], {
				type: "text/plain;charset=utf-8",
			});
	}
}

export async function downloadCoverLetter(
	format: ResumeDownloadFormat,
	resume: ResumeDocument,
	text: string,
	filename: string,
	signal: AbortSignal,
) {
	if (format === "pdf") {
		const { downloadCoverLetterPdf } = await loadAppFeature(
			() => import("@/lib/exporters/pdf-exporter"),
		);
		await downloadCoverLetterPdf(resume, text, filename, signal);
		return;
	}

	const blob = await createEditableLetterBlob(format, resume, text);
	signal.throwIfAborted();
	downloadBlob(blob, filename);
}
