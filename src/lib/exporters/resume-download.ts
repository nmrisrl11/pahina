import { loadAppFeature } from "@/lib/load-app-feature";

const loaders = {
	pdf: () => import("@/lib/exporters/pdf-exporter").then(({ pdfExporter }) => pdfExporter),
	docx: () => import("@/lib/exporters/word-exporter").then(({ wordExporter }) => wordExporter),
	txt: () => import("@/lib/exporters/text-exporter").then(({ textExporter }) => textExporter),
	md: () =>
		import("@/lib/exporters/markdown-exporter").then(({ markdownExporter }) => markdownExporter),
};

export type ResumeDownloadFormat = keyof typeof loaders;

export async function loadResumeExporter(format: ResumeDownloadFormat) {
	try {
		return await loadAppFeature(loaders[format]);
	} catch (error) {
		if (globalThis.navigator?.onLine !== false) throw error;
		throw new Error(
			format === "pdf"
				? "Reconnect to load PDF download, or use Print / save as PDF."
				: "Reconnect to load this download format.",
			{ cause: error },
		);
	}
}
