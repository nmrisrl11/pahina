import { ArrowLeftIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentSheet } from "@/features/preview/document-sheet";
import { paperDimensions } from "@/features/preview/paper-size";
import { PreviewZoomControl, type PreviewZoom } from "@/features/preview/preview-pane";
import { loadResumeFonts } from "@/features/preview/resume-fonts";
import { DeleteDialog } from "@/features/workspace/delete-dialog";
import { ExportMenuItems, ExportMenuTrigger, formatLabels } from "@/features/workspace/export-menu";
import { resumePath, type WorkspaceContext } from "@/features/workspace/workspace-navigation";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { coverLetterLabel, readCoverLetters } from "@/lib/cover-letters";
import { downloadCoverLetter } from "@/lib/exporters/cover-letter-download";
import { printExporter } from "@/lib/exporters/print-exporter";
import type { ResumeDownloadFormat } from "@/lib/exporters/resume-download";
import { sanitizeExportStem } from "@/lib/filename";
import { AppFeatureLoadError } from "@/lib/load-app-feature";
import { trackDownload, trackPrint } from "@/lib/web-analytics";
import { coverLetterTitleLimit, type CoverLetter } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

export function CoverLetterWorkspace({
	resumeId,
	focusOnOpen,
	showNotice,
	onError,
}: {
	resumeId: string;
	focusOnOpen: boolean;
} & Pick<WorkspaceContext, "showNotice" | "onError">) {
	const fieldId = useId();
	const titleId = useId();
	const selectId = useId();
	const hintId = useId();
	const fitId = useId();
	const previewId = useId();
	const heading = useRef<HTMLHeadingElement>(null);
	const titleField = useRef<HTMLInputElement>(null);
	const newButton = useRef<HTMLButtonElement>(null);
	const printPending = useRef(false);
	const downloadPending = useRef<AbortController | null>(null);
	const saveStatus = useStore(editorStore, (state) => state.saveStatus);
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const basics = useStore(editorStore, (state) => state.draft?.basics);
	const appearance = useStore(editorStore, (state) => state.draft?.appearance);
	const savedLetters = useStore(editorStore, (state) => state.draft?.coverLetters);
	const legacyLetter = useStore(editorStore, (state) => state.draft?.coverLetter);
	const letters = useMemo(
		() => readCoverLetters({ coverLetters: savedLetters, coverLetter: legacyLetter }),
		[savedLetters, legacyLetter],
	);
	const [selectedId, setSelectedId] = useState<string>();
	const active = letters.find(({ id }) => id === selectedId) ?? letters[0];
	const [deleteTarget, setDeleteTarget] = useState<CoverLetter>();
	const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
	const [sheet, setSheet] = useState<HTMLElement | null>(null);
	const [width, setWidth] = useState(0);
	const [height, setHeight] = useState(0);
	const [zoom, setZoom] = useState<PreviewZoom>("fit");
	const [printing, setPrinting] = useState(false);
	const [downloading, setDownloading] = useState<ResumeDownloadFormat | null>(null);
	const [printError, setPrintError] = useState("");

	const paperSize = appearance?.paperSize ?? "a4";
	const paper = paperDimensions[paperSize];
	const scale = zoom === "fit" ? Math.min(1, (width || paper.width) / paper.width) : zoom / 100;
	const text = active?.text.trim() ?? "";
	const overflows = height > Math.round(paper.height);
	const canDownloadEditable = Boolean(text && !busy && !printing && !downloading);
	const canExportPdf = Boolean(sheet && height && !overflows && canDownloadEditable);

	useEffect(() => () => downloadPending.current?.abort(), []);

	useEffect(() => {
		if (focusOnOpen) heading.current?.focus();
	}, [focusOnOpen]);

	useEffect(() => {
		if (!viewport || !sheet) return;
		const observer = new ResizeObserver((entries) => {
			for (const entry of entries) {
				if (entry.target === viewport) setWidth(entry.contentRect.width);
				if (entry.target === sheet) setHeight(sheet.offsetHeight);
			}
		});
		observer.observe(viewport);
		observer.observe(sheet, { box: "border-box" });
		return () => observer.disconnect();
	}, [viewport, sheet]);

	async function printLetter() {
		const resume = editorStore.getState().getActiveResume();
		if (
			!sheet ||
			!resume ||
			!active ||
			!canExportPdf ||
			printPending.current ||
			downloadPending.current
		)
			return;
		printPending.current = true;
		setPrinting(true);
		setPrintError("");
		try {
			await loadResumeFonts(sheet, sheet.textContent ?? "");
			if (!sheet.isConnected) return;
			const measuredHeight = sheet.offsetHeight;
			setHeight(measuredHeight);
			if (measuredHeight > Math.round(paper.height)) return;
			await printExporter.export(resume, {
				filename: filenameFor(active, resume.basics.fullName || resume.title),
			});
			trackPrint("cover_letter");
		} catch (error) {
			setPrintError(error instanceof Error ? error.message : "Could not print the cover letter.");
		} finally {
			printPending.current = false;
			setPrinting(false);
		}
	}

	async function downloadLetter(format: ResumeDownloadFormat) {
		const resume = editorStore.getState().getActiveResume();
		const allowed = format === "pdf" ? canExportPdf : canDownloadEditable;
		if (!resume || !active || !allowed || downloadPending.current || printPending.current) return;
		const controller = new AbortController();
		downloadPending.current = controller;
		setDownloading(format);
		setPrintError("");
		try {
			await downloadCoverLetter(
				format,
				resume,
				text,
				filenameFor(active, resume.basics.fullName || resume.title, format),
				controller.signal,
			);
			trackDownload(format, "cover_letter");
			showNotice({ message: "Download started", detail: formatLabels[format], download: true });
		} catch (error) {
			if (controller.signal.aborted) return;
			if (error instanceof AppFeatureLoadError) onError(error);
			else
				setPrintError(
					format === "pdf"
						? "The PDF download couldn’t finish. Use Print / save as PDF to export this letter."
						: "The download couldn’t finish. Try exporting this letter again.",
				);
		} finally {
			downloadPending.current = null;
			setDownloading(null);
		}
	}

	const print = () => void printLetter();
	useKeyboardShortcuts({ print, ready: Boolean(sheet) && !deleteTarget, canPrint: canExportPdf });

	if (!basics || !appearance) return null;

	return (
		<>
			<header className="workspace-toolbar border-b bg-surface" data-print-hide="true">
				<div className="workspace-toolbar-inner flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
					<Button asChild variant="ghost" className="shrink-0 pointer-coarse:min-h-11">
						<Link to={resumePath(resumeId)} aria-label="Back to resume">
							<ArrowLeftIcon data-icon="inline-start" />
							Resume
						</Link>
					</Button>
					<div className="workspace-toolbar-actions">
						<DropdownMenu modal={false}>
							<ExportMenuTrigger
								busy={printing || Boolean(downloading)}
								disabled={!canDownloadEditable && !printing && !downloading}
							/>
							<ExportMenuItems
								canPrint={canExportPdf}
								canDownloadPdf={canExportPdf}
								canDownloadEditable={canDownloadEditable}
								print={print}
								download={(format) => void downloadLetter(format)}
							/>
						</DropdownMenu>
					</div>
				</div>
			</header>
			<main
				id="workspace-main"
				tabIndex={-1}
				className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,42fr)_minmax(0,58fr)]"
				data-resume-print-flow="true"
			>
				<section
					aria-labelledby="cover-letter-heading"
					className="subtle-scrollbar flex min-h-0 min-w-0 flex-col p-5 sm:p-8 lg:overflow-y-auto"
					data-print-hide="true"
				>
					<div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5">
						<header className="grid gap-2">
							<h1
								id="cover-letter-heading"
								ref={heading}
								tabIndex={-1}
								className="font-display text-3xl sm:text-4xl"
							>
								Cover letter
							</h1>
							<p id={hintId} className="text-sm text-muted-foreground">
								Write your greeting, message, and sign-off. Your resume’s header and layout are
								applied automatically.
							</p>
						</header>
						<div className="flex items-end gap-2">
							{active && (
								<Field className="min-w-0 flex-1 gap-1.5">
									<FieldLabel htmlFor={selectId}>Saved letters</FieldLabel>
									<select
										id={selectId}
										value={active.id}
										disabled={busy || printing}
										onChange={(event) => {
											setSelectedId(event.target.value);
											setPrintError("");
										}}
										className="min-h-9 w-full truncate rounded-md border border-input bg-surface px-2 text-base focus-visible:outline-2 focus-visible:outline-ring sm:text-sm pointer-coarse:min-h-11"
									>
										{letters.map((letter) => (
											<option key={letter.id} value={letter.id}>
												{coverLetterLabel(letter)}
											</option>
										))}
									</select>
								</Field>
							)}
							<Button
								ref={newButton}
								variant="outline"
								disabled={busy || printing}
								className="shrink-0 pointer-coarse:min-h-11"
								onClick={() => {
									setSelectedId(editorStore.getState().createCoverLetter());
									setPrintError("");
									requestAnimationFrame(() => {
										titleField.current?.focus();
										titleField.current?.select();
									});
								}}
							>
								<PlusIcon data-icon="inline-start" />
								New letter
							</Button>
						</div>
						{active ? (
							<>
								<div className="flex items-end gap-2">
									<Field className="min-w-0 flex-1 gap-1.5">
										<FieldLabel htmlFor={titleId}>Letter name</FieldLabel>
										<Input
											ref={titleField}
											id={titleId}
											value={active.title}
											maxLength={coverLetterTitleLimit}
											disabled={busy || printing}
											onChange={(event) =>
												editorStore
													.getState()
													.updateCoverLetter(active.id, "title", event.target.value)
											}
										/>
									</Field>
									<Button
										variant="outline"
										size="icon"
										aria-label="Delete letter"
										disabled={busy || printing}
										onClick={() => setDeleteTarget(active)}
										className="shrink-0 pointer-coarse:size-11"
									>
										<Trash2Icon />
									</Button>
								</div>
								<Field className="min-h-0 flex-1 gap-2">
									<FieldLabel htmlFor={fieldId}>Letter text</FieldLabel>
									<Textarea
										id={fieldId}
										dir="auto"
										aria-describedby={overflows ? `${hintId} ${fitId}` : hintId}
										className="max-h-[min(60dvh,28rem)] min-h-56 flex-1 resize-none px-4 py-3 leading-relaxed lg:field-sizing-fixed lg:max-h-none"
										placeholder="Dear hiring team,"
										disabled={busy || printing}
										value={active.text}
										onChange={(event) =>
											editorStore
												.getState()
												.updateCoverLetter(active.id, "text", event.target.value)
										}
									/>
									<div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
										<FieldDescription role="status">
											{saveStatus === "error"
												? "Unsaved changes"
												: saveStatus === "saving"
													? "Saving…"
													: "Saved locally"}
										</FieldDescription>
										<FieldDescription id={fitId} role="status">
											{overflows && "Shorten your letter to one page for PDF or print."}
										</FieldDescription>
										{saveStatus === "error" && (
											<Button
												variant="outline"
												size="sm"
												onClick={() => {
													// The editor store exposes the error through saveStatus.
													void editorStore
														.getState()
														.flush()
														.catch(() => {});
												}}
											>
												Retry save
											</Button>
										)}
									</div>
								</Field>
							</>
						) : (
							<FieldDescription>
								No letters yet. Create a letter for the job you’re applying to.
							</FieldDescription>
						)}
						{downloading && (
							<p role="status" className="text-sm text-muted-foreground">
								Creating {formatLabels[downloading]}…
							</p>
						)}
						{printError && (
							<p role="alert" className="text-sm text-danger">
								{printError}
							</p>
						)}
					</div>
				</section>
				<section
					className="flex min-h-0 min-w-0 flex-col border-t bg-surface-subtle lg:border-t-0 lg:border-l"
					aria-labelledby={previewId}
					data-resume-print-flow="true"
				>
					<header
						className="flex flex-wrap items-center justify-between gap-3 border-b bg-surface px-4 py-2.5 sm:px-6"
						data-print-hide="true"
					>
						<div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
							<h2 id={previewId} className="text-sm font-medium">
								Preview
							</h2>
							<span className="font-mono text-xs text-muted-foreground">
								{paperSize === "letter" ? "Letter" : "A4"}
							</span>
							{Boolean(text && height) && (
								<span className="font-mono text-xs text-muted-foreground">
									{overflows ? "· Over one page" : "· 1 page"}
								</span>
							)}
						</div>
						<PreviewZoomControl zoom={zoom} onZoomChange={setZoom} />
					</header>
					<div
						className="resume-preview-scroll subtle-scrollbar min-h-0 min-w-0 flex-1 overflow-auto overscroll-x-contain px-4 py-6 sm:px-6 lg:overscroll-contain"
						role="region"
						aria-label="Scrollable cover letter preview"
						tabIndex={0}
						data-resume-print-flow="true"
					>
						<div ref={setViewport} data-resume-print-flow="true">
							<div
								className="resume-preview-frame overflow-clip"
								style={{
									width: paper.width * scale,
									height: Math.max(paper.height, height) * scale,
								}}
								data-resume-print-flow="true"
							>
								<div
									className="resume-preview-canvas"
									style={{ transform: `scale(${scale})` }}
									data-resume-print-flow="true"
								>
									<DocumentSheet
										ref={setSheet}
										basics={basics}
										appearance={appearance}
										label="Cover letter sheet"
									>
										{text && (
											<p className="cover-letter-copy" dir="auto">
												{text}
											</p>
										)}
									</DocumentSheet>
								</div>
							</div>
						</div>
					</div>
				</section>
			</main>
			{deleteTarget && (
				<DeleteDialog
					label="Delete letter"
					description={<>Remove “{coverLetterLabel(deleteTarget)}” from this resume.</>}
					onClose={() => setDeleteTarget(undefined)}
					onConfirm={() => {
						editorStore.getState().removeCoverLetter(deleteTarget.id);
						return Promise.resolve();
					}}
					restoreFocus={(event) => {
						event.preventDefault();
						(document.getElementById(selectId) ?? newButton.current)?.focus();
					}}
				/>
			)}
		</>
	);
}

function filenameFor(
	letter: CoverLetter,
	resumeName: string,
	format: ResumeDownloadFormat = "pdf",
) {
	const stem = sanitizeExportStem(`${coverLetterLabel(letter)} - ${resumeName}`);
	return `${stem || "Cover Letter"}.${format}`;
}
