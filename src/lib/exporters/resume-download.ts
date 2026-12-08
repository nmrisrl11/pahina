import { loadAppFeature } from "@/lib/load-app-feature";

const loaders = {
	pdf: () => import("@/lib/exporters/pdf-exporter").then(({ pdfExporter }) => pdfExporter),
	docx: () => import("@/lib/exporters/word-exporter").then(({ wordExporter }) => wordExporter),
	txt: () => import("@/lib/exporters/text-exporter").then(({ textExporter }) => textExporter),
};

export type ResumeDownloadFormat = keyof typeof loaders;

export function loadResumeExporter(format: ResumeDownloadFormat) {
	return loadAppFeature(loaders[format]);
}
