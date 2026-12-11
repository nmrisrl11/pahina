import { ChevronDownIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ResumeSummary } from "@/db/repositories/resume-repository";
import type { BatchFile, BatchFormat, BatchResult } from "@/features/library/library-downloads";
import { resumePath, type WorkspaceContext } from "@/features/workspace/workspace-navigation";
import type { WorkspaceSuccess } from "@/features/workspace/workspace-notices";
import { downloadBlob } from "@/lib/exporters/download";
import { AppFeatureLoadError, loadAppFeature } from "@/lib/load-app-feature";
import { trackDownload } from "@/lib/web-analytics";
import { uiStore } from "@/stores/ui-store";

const formats = [
	{ id: "pdf", label: "PDF" },
	{ id: "docx", label: "Word (.docx)" },
	{ id: "txt", label: "Plain text (.txt)" },
	{ id: "md", label: "Markdown (.md)" },
] as const;

export const downloadSelectedId = "library-download-selected";

type BatchModule = typeof import("@/features/library/library-downloads");
type Job = {
	format: BatchFormat;
	progress?: string;
	result?: BatchResult;
	file?: BatchFile | null;
	error?: string;
	saved?: boolean;
};

const failureLabels = {
	retry: "Couldn’t prepare this file.",
	missing: "This resume is no longer in the Library.",
	print: "This PDF needs browser print.",
};

export function LibrarySelectionBar({
	selected,
	count,
	hiddenCount,
	disabled,
	onError,
	showNotice,
	setSelectionToolbar,
	onSend,
	clearAction,
	children,
}: Pick<WorkspaceContext, "onError" | "showNotice" | "setSelectionToolbar"> & {
	selected: readonly ResumeSummary[];
	count: string;
	hiddenCount: string;
	disabled: boolean;
	onSend: () => void;
	clearAction: ReactNode;
	children: ReactNode;
}) {
	const [job, setJob] = useState<Job | null>(null);
	const active = useRef<AbortController | null>(null);
	const trigger = useRef<HTMLButtonElement>(null);
	const dismiss = useRef<HTMLButtonElement>(null);
	const savedNotice = useRef<WorkspaceSuccess | null>(null);

	useEffect(() => () => active.current?.abort(), []);

	function close() {
		active.current?.abort();
		active.current = null;
		if (savedNotice.current) {
			showNotice(savedNotice.current);
			savedNotice.current = null;
		}
		setJob(null);
	}

	async function prepare(
		format: BatchFormat,
		produce: (
			batch: BatchModule,
			signal: AbortSignal,
			progress: (current: number, total: number) => void,
		) => Promise<BatchResult>,
	) {
		if (active.current) return;
		const controller = new AbortController();
		const { signal } = controller;
		active.current = controller;
		let result: BatchResult | undefined;
		setJob({ format, progress: "Preparing selected resumes…" });
		try {
			const batch = await loadAppFeature(() => import("@/features/library/library-downloads"));
			signal.throwIfAborted();
			result = await produce(batch, signal, (current, total) => {
				setJob({ format, progress: `Preparing ${current} of ${total}…` });
			});
			signal.throwIfAborted();
			if (result.format !== "json" && result.items.length > 1) {
				setJob({ format, result, progress: "Packaging files…" });
			}
			const file =
				result.format === "json" ? result.file : await batch.packageBatch(result, signal);
			if (!signal.aborted) setJob({ format, result, file });
		} catch (error) {
			if (signal.aborted) return;
			if (!result && error instanceof AppFeatureLoadError) {
				close();
				onError(error);
				return;
			}
			setJob({
				format,
				result,
				error: result
					? "Couldn’t package the prepared files."
					: "Couldn’t read the selected resumes.",
			});
		} finally {
			if (active.current === controller) active.current = null;
		}
	}

	function start(format: BatchFormat) {
		void prepare(format, (batch, signal, progress) =>
			batch.startBatch(selected, format, signal, progress),
		);
	}

	const result = job?.result;
	const zip = job?.file?.filename.endsWith(".zip");
	const backup = result?.format === "json";
	const documentResult = result && result.format !== "json" ? result : undefined;
	const failures = documentResult?.items.filter((item) => item.status !== "ready") ?? [];
	const ready = documentResult ? documentResult.items.length - failures.length : 0;
	const retry = documentResult && failures.some((item) => item.status === "retry");
	let status = job?.progress ?? job?.error;
	if (!status && result) {
		if (result.format === "json") {
			status = result.file
				? `Backup ready · ${result.count} ${result.count === 1 ? "resume" : "resumes"}`
				: "Backup unavailable because some selected resumes are missing.";
		} else {
			const total = result.items.length;
			status = `${ready} of ${total} ${total === 1 ? "file" : "files"} ready`;
		}
		if (job?.saved) status = `${status}. Download started.`;
	}

	return (
		<>
			{selected.length > 0 && (
				<div
					ref={setSelectionToolbar}
					role="group"
					aria-label="Selected resumes"
					className="library-selection-bar"
				>
					<div className="library-selection-summary">
						<div aria-hidden="true" className="min-w-0 ps-1">
							<p className="font-mono text-sm font-medium tabular-nums">{count}</p>
							{hiddenCount && <p className="text-xs text-muted-foreground">{hiddenCount}</p>}
						</div>
						{clearAction}
					</div>
					<div className="library-selection-actions">
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									ref={trigger}
									id={downloadSelectedId}
									className="max-sm:flex-1 pointer-coarse:min-h-11"
									disabled={disabled}
								>
									Export &amp; send
									<ChevronDownIcon data-icon="inline-end" className="size-3.5" />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent
								align="end"
								side="top"
								className="w-max min-w-[min(13rem,var(--radix-dropdown-menu-content-available-width))]"
								onCloseAutoFocus={(event) => {
									if (active.current || uiStore.getState().overlay?.type === "transfer") {
										event.preventDefault();
									}
								}}
							>
								<DropdownMenuGroup>
									{formats.map(({ id, label }) => (
										<DropdownMenuItem key={id} onSelect={() => start(id)}>
											{label}
										</DropdownMenuItem>
									))}
									<DropdownMenuItem onSelect={() => start("json")}>
										Backup selected (.json)
									</DropdownMenuItem>
								</DropdownMenuGroup>
								<DropdownMenuSeparator />
								<DropdownMenuGroup>
									<DropdownMenuItem onSelect={onSend}>Send to another device</DropdownMenuItem>
								</DropdownMenuGroup>
							</DropdownMenuContent>
						</DropdownMenu>
						{children}
					</div>
				</div>
			)}
			<Dialog
				open={job !== null}
				onOpenChange={(open) => {
					if (!open) close();
				}}
			>
				<DialogContent
					showCloseButton={false}
					className="sm:max-w-md"
					onInteractOutside={(event) => event.preventDefault()}
					onOpenAutoFocus={(event) => {
						event.preventDefault();
						dismiss.current?.focus();
					}}
					onCloseAutoFocus={(event) => {
						event.preventDefault();
						(trigger.current ?? document.getElementById("library-heading"))?.focus();
					}}
				>
					<DialogHeader>
						<DialogTitle>
							{job?.format === "json" ? "Selected resume backup" : "Download resumes"}
						</DialogTitle>
						<DialogDescription role="status">{status}</DialogDescription>
					</DialogHeader>
					{!job?.progress && failures.length > 0 && (
						<ul
							className="max-h-48 divide-y overflow-auto rounded-md border"
							aria-label="Files that couldn’t be prepared"
						>
							{failures.map((item) => (
								<li key={item.id} className="px-3 py-2 wrap-anywhere">
									<p className="font-medium">{item.title}</p>
									<p className="text-xs text-muted-foreground">{failureLabels[item.status]}</p>
									{item.status === "print" && (
										<Link
											to={resumePath(item.id)}
											target="_blank"
											rel="noreferrer"
											className="mt-1 inline-flex items-center underline underline-offset-2 pointer-coarse:min-h-11"
										>
											Open resume to print
										</Link>
									)}
								</li>
							))}
						</ul>
					)}
					{backup && result.missing.length > 0 && (
						<ul
							className="max-h-48 list-inside list-disc overflow-auto text-muted-foreground"
							aria-label="Missing resumes"
						>
							{result.missing.map((title, index) => (
								<li key={index} className="wrap-anywhere">
									{title}
								</li>
							))}
						</ul>
					)}
					<DialogFooter>
						<Button
							ref={dismiss}
							type="button"
							variant="ghost"
							className="pointer-coarse:min-h-11"
							onClick={close}
						>
							{job?.progress ? "Cancel" : "Done"}
						</Button>
						{!job?.progress && job?.error && documentResult && (
							<Button
								type="button"
								variant="outline"
								className="pointer-coarse:min-h-11"
								onClick={() => void prepare(documentResult.format, async () => documentResult)}
							>
								Retry packaging
							</Button>
						)}
						{!job?.progress && retry && (
							<Button
								type="button"
								variant="outline"
								className="pointer-coarse:min-h-11"
								onClick={() =>
									void prepare(documentResult.format, (batch, signal, progress) =>
										batch.retryBatch(documentResult, signal, progress),
									)
								}
							>
								Retry failed files
							</Button>
						)}
						{job?.file && (
							<Button
								type="button"
								className="pointer-coarse:min-h-11"
								onClick={() => {
									if (!job.file) return;
									downloadBlob(job.file.blob, job.file.filename);
									trackDownload(job.format, "library", zip ? "zip" : "file");
									savedNotice.current = {
										message: backup ? "Backup download started" : "Download started",
										detail: zip
											? `${ready.toLocaleString()} ${ready === 1 ? "file" : "files"} in one ZIP`
											: undefined,
										download: true,
									};
									setJob({ ...job, saved: true });
								}}
							>
								{backup ? "Save JSON backup" : zip ? "Save ZIP" : "Save file"}
							</Button>
						)}
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}
