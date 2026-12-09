import { downloadBlob } from "@/lib/exporters/download";
import type { PdfRequest, PdfWorkerResult } from "@/lib/exporters/pdf-document";
import {
	PdfPageBreakError,
	type ResumeFileExporter,
	type ResumeFileOptions,
} from "@/lib/exporters/types";
import { buildResumeDocument, documentHeader } from "@/lib/resume-document";
import type { ResumeDocument } from "@/schemas/resume-schema";

const errorMessage =
	"The PDF download could not finish. Use Print / save as PDF to export this resume.";
async function renderPdf(worker: Worker, request: PdfRequest, signal?: AbortSignal) {
	signal?.throwIfAborted();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let abort: (() => void) | undefined;
	try {
		return await new Promise<ArrayBuffer>((resolve, reject) => {
			abort = () => reject(signal?.reason);
			signal?.addEventListener("abort", abort, { once: true });
			timer = setTimeout(() => reject(new Error(errorMessage)), 60_000);
			worker.onmessage = ({ data }: MessageEvent<PdfWorkerResult>) => {
				if (data.pdf) resolve(data.pdf);
				else reject(data.pageMismatch ? new PdfPageBreakError() : new Error(errorMessage));
			};
			worker.onerror = (event) => {
				event.preventDefault();
				reject(new Error(errorMessage));
			};
			worker.onmessageerror = () => reject(new Error(errorMessage));
			worker.postMessage(request);
		});
	} finally {
		if (abort) signal?.removeEventListener("abort", abort);
		clearTimeout(timer);
		worker.onmessage = null;
		worker.onerror = null;
		worker.onmessageerror = null;
	}
}

function openSession() {
	let worker: Worker | undefined;
	const close = () => {
		worker?.terminate();
		worker = undefined;
	};
	async function createRequestBlob(request: PdfRequest, signal?: AbortSignal) {
		signal?.throwIfAborted();
		worker ??= new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" });
		try {
			return new Blob([await renderPdf(worker, request, signal)], { type: "application/pdf" });
		} catch (error) {
			if (!(error instanceof PdfPageBreakError)) close();
			throw error;
		}
	}
	return {
		close,
		createRequestBlob,
		async createBlob(resume: ResumeDocument, { pageBreaks, signal }: ResumeFileOptions = {}) {
			signal?.throwIfAborted();
			const anchoredBreaks = pageBreaks?.filter((block) => block !== null);
			if (anchoredBreaks?.length !== pageBreaks?.length) throw new PdfPageBreakError();
			return createRequestBlob(
				{
					content: buildResumeDocument(resume),
					appearance: resume.appearance,
					pageBreaks: anchoredBreaks,
				},
				signal,
			);
		},
	};
}

export async function downloadCoverLetterPdf(
	resume: ResumeDocument,
	text: string,
	filename: string,
	signal: AbortSignal,
) {
	const session = openSession();
	try {
		const pdf = await session.createRequestBlob(
			{
				content: { ...documentHeader(resume.basics), sections: [] },
				appearance: resume.appearance,
				pageBreaks: [],
				coverLetter: text,
			},
			signal,
		);
		signal.throwIfAborted();
		downloadBlob(pdf, filename);
	} finally {
		session.close();
	}
}

async function createBlob(resume: ResumeDocument, options?: ResumeFileOptions) {
	const session = openSession();
	try {
		return await session.createBlob(resume, options);
	} finally {
		session.close();
	}
}

export const pdfExporter: ResumeFileExporter = {
	createBlob,
	openSession,
	async export(resume, { filename, pageBreaks }) {
		downloadBlob(await createBlob(resume, { pageBreaks }), filename);
	},
};
