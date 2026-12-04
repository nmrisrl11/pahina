import { downloadBlob } from "@/lib/exporters/download";
import type { PdfRequest, PdfWorkerResult } from "@/lib/exporters/pdf-document";
import type { ResumeExporter } from "@/lib/exporters/types";
import { buildResumeDocument } from "@/lib/resume-document";

const errorMessage =
	"The PDF download could not finish. Use Print / save as PDF to export this resume.";
const pageBreakError =
	"Download PDF couldn’t match the preview page breaks. Use Print / save as PDF for this resume.";

async function renderPdf(request: PdfRequest) {
	const worker = new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" });
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await new Promise<ArrayBuffer>((resolve, reject) => {
			timer = setTimeout(() => reject(new Error(errorMessage)), 60_000);
			worker.onmessage = ({ data }: MessageEvent<PdfWorkerResult>) => {
				if (data.pdf) resolve(data.pdf);
				else reject(new Error(data.pageMismatch ? pageBreakError : errorMessage));
			};
			worker.onerror = (event) => {
				event.preventDefault();
				reject(new Error(errorMessage));
			};
			worker.onmessageerror = () => reject(new Error(errorMessage));
			worker.postMessage(request);
		});
	} finally {
		clearTimeout(timer);
		worker.terminate();
	}
}

export const pdfExporter: ResumeExporter = {
	id: "pdf-download",
	label: "Download PDF",
	async export(resume, { filename, pageBreaks }) {
		const anchoredBreaks = pageBreaks?.filter((block) => block !== null);
		if (anchoredBreaks?.length !== pageBreaks?.length) throw new Error(pageBreakError);
		const pdf = await renderPdf({
			content: buildResumeDocument(resume),
			appearance: resume.appearance,
			pageBreaks: anchoredBreaks,
		});
		downloadBlob(new Blob([pdf], { type: "application/pdf" }), filename);
	},
};
