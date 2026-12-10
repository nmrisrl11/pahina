import { resumeRepository, type ResumeSummary } from "@/db/repositories/resume-repository";
import { createJsonBackupBlob } from "@/lib/exporters/json-exporter";
import { loadResumeExporter, type ResumeDownloadFormat } from "@/lib/exporters/resume-download";
import { PdfPageBreakError } from "@/lib/exporters/types";
import { resumeExportFilename, workspaceBackupFilename } from "@/lib/filename";
import { loadAppFeature } from "@/lib/load-app-feature";
import { displayResumeTitle } from "@/lib/resume-text";
import type { ResumeDocument } from "@/schemas/resume-schema";

export type BatchFormat = ResumeDownloadFormat | "json";
export type BatchFile = { filename: string; blob: Blob };
type BatchItem = { id: string; title: string } & (
	| { status: "ready"; file: BatchFile }
	| { status: "retry"; resume: ResumeDocument; filename: string }
	| { status: "missing" | "print" }
);
type DocumentBatch = { format: ResumeDownloadFormat; date: Date; items: BatchItem[] };
export type BatchResult =
	| DocumentBatch
	| { format: "json"; count: number; file: BatchFile | null; missing: string[] };
type Progress = (current: number, total: number) => void;

function reserveFilename(filename: string, used: Set<string>) {
	const dot = filename.lastIndexOf(".");
	const stem = filename.slice(0, dot);
	const extension = filename.slice(dot);
	let candidate = filename;
	let suffix = 2;
	while (used.has(candidate.normalize("NFC").toLowerCase())) {
		candidate = `${stem} (${suffix++})${extension}`;
	}
	used.add(candidate.normalize("NFC").toLowerCase());
	return candidate;
}

export async function startBatch(
	selection: readonly Pick<ResumeSummary, "id" | "title">[],
	format: BatchFormat,
	signal: AbortSignal,
	onProgress: Progress,
): Promise<BatchResult> {
	signal.throwIfAborted();
	const date = new Date();
	const ids = selection.map(({ id }) => id);
	if (format === "json") {
		const { resumes, snapshots } = await resumeRepository.readBackup(ids);
		signal.throwIfAborted();
		const availableIds = new Set(resumes.map(({ id }) => id));
		const missing = selection.flatMap(({ id, title }) =>
			availableIds.has(id) ? [] : [displayResumeTitle(title)],
		);
		return {
			format,
			count: selection.length,
			missing,
			file: missing.length
				? null
				: {
						filename: workspaceBackupFilename(date).replace(
							"Pahina Backup",
							"Pahina Selected Backup",
						),
						blob: createJsonBackupBlob(resumes, date, snapshots),
					},
		};
	}
	const resumes = await resumeRepository.getByIds(ids);
	signal.throwIfAborted();
	const used = new Set<string>();
	const items = selection.map(({ id, title }, index): BatchItem => {
		const resume = resumes[index];
		const label = displayResumeTitle(resume?.title ?? title);
		return resume
			? {
					id,
					title: label,
					status: "retry",
					resume,
					filename: reserveFilename(resumeExportFilename(resume, format), used),
				}
			: { id, title: label, status: "missing" };
	});
	return retryBatch({ format, date, items }, signal, onProgress);
}

export async function retryBatch(batch: DocumentBatch, signal: AbortSignal, onProgress: Progress) {
	signal.throwIfAborted();
	const { format } = batch;
	const total = batch.items.filter(({ status }) => status === "retry").length;
	if (!total) return batch;
	const exporter = await loadResumeExporter(format);
	const measureSheet =
		format === "pdf"
			? (await loadAppFeature(() => import("@/features/preview/measure-export-sheet")))
					.measureExportSheet
			: undefined;
	const items: BatchItem[] = [];
	let current = 0;
	const session = exporter.openSession?.();
	const generator = session ?? exporter;
	if (session) signal.addEventListener("abort", session.close, { once: true });
	try {
		for (const item of batch.items) {
			signal.throwIfAborted();
			if (item.status !== "retry") {
				items.push(item);
				continue;
			}
			onProgress(++current, total);
			const { resume, filename, id, title } = item;
			try {
				const pageBreaks = await measureSheet?.(resume, signal);
				const blob = await generator.createBlob(resume, { pageBreaks, signal });
				signal.throwIfAborted();
				items.push({ id, title, status: "ready", file: { filename, blob } });
			} catch (error) {
				signal.throwIfAborted();
				items.push(error instanceof PdfPageBreakError ? { id, title, status: "print" } : item);
			}
		}
		return { ...batch, items };
	} finally {
		if (session) {
			signal.removeEventListener("abort", session.close);
			session.close();
		}
	}
}

export async function packageBatch(
	batch: DocumentBatch,
	signal: AbortSignal,
): Promise<BatchFile | null> {
	signal.throwIfAborted();
	const files = batch.items.flatMap((item) => (item.status === "ready" ? [item.file] : []));
	if (!files.length) return null;
	if (batch.items.length === 1) return files[0];
	const { default: JSZip } = await loadAppFeature(() => import("jszip"));
	signal.throwIfAborted();
	const zip = new JSZip();
	for (const { filename, blob } of files) zip.file(filename, blob, { date: batch.date });
	// Let the browser collect the archive without JSZip joining it into an extra byte array.
	const archive = zip.generateInternalStream({
		type: "uint8array",
		compression: "STORE",
		streamFiles: true,
	});
	let onAbort: (() => void) | undefined;
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			onAbort = () => {
				archive.pause();
				controller.error(signal.reason);
			};
			signal.addEventListener("abort", onAbort, { once: true });
			archive
				.on("data", (chunk) => {
					if (signal.aborted) return;
					controller.enqueue(chunk);
					if ((controller.desiredSize ?? 0) <= 0) archive.pause();
				})
				.on("error", (error) => controller.error(error))
				.on("end", () => {
					if (!signal.aborted) controller.close();
				});
		},
		pull() {
			archive.resume();
		},
		cancel() {
			archive.pause();
		},
	});
	try {
		const blob = await new Response(stream, {
			headers: { "Content-Type": "application/zip" },
		}).blob();
		signal.throwIfAborted();
		return {
			filename: `Pahina Resumes - ${batch.date.toISOString().slice(0, 10)}.zip`,
			blob,
		};
	} finally {
		if (onAbort) signal.removeEventListener("abort", onAbort);
	}
}
