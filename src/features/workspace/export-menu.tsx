import { CheckIcon, ChevronDownIcon, DownloadIcon, FileTextIcon, PrinterIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadActiveResume } from "@/features/workspace/workspace-commands";
import type { ResumeDownloadFormat } from "@/lib/exporters/resume-download";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const formatLabels = { pdf: "PDF", docx: "Word document", txt: "text file" };
type DownloadStatus = { format: ResumeDownloadFormat; phase: "preparing" | "creating" | "started" };

export function ExportMenu({
	disabled,
	canPrint,
	print,
	onError,
}: {
	disabled: boolean;
	canPrint: boolean;
	print: () => void;
	onError: (error: unknown) => void;
}) {
	const hasResume = useStore(editorStore, ({ metadata }) => metadata !== null);
	const open = useStore(uiStore, ({ overlay }) => overlay?.type === "export");
	const [status, setStatus] = useState<DownloadStatus | null>(null);
	const [showProgress, setShowProgress] = useState(false);
	const pending = useRef(false);
	const preparing = status !== null && status.phase !== "started";

	useEffect(() => {
		if (!preparing) return;
		const timer = window.setTimeout(() => setShowProgress(true), 200);
		return () => window.clearTimeout(timer);
	}, [preparing]);

	useEffect(() => {
		if (status?.phase !== "started") return;
		const timer = window.setTimeout(() => setStatus(null), 3000);
		return () => window.clearTimeout(timer);
	}, [status]);

	async function download(format: ResumeDownloadFormat) {
		if (pending.current) return;
		pending.current = true;
		setShowProgress(false);
		setStatus({ format, phase: "preparing" });
		try {
			const started = await downloadActiveResume(format, () =>
				setStatus({ format, phase: "creating" }),
			);
			setStatus(started ? { format, phase: "started" } : null);
		} catch (error) {
			setStatus(null);
			onError(error);
		} finally {
			pending.current = false;
		}
	}

	const visibleStatus = status && (!preparing || showProgress) ? status : null;

	return (
		<div className="relative ml-auto shrink-0">
			<DropdownMenu
				open={open}
				onOpenChange={(next) => {
					const { overlay, setOverlay } = uiStore.getState();
					if (next || overlay?.type === "export") setOverlay(next ? { type: "export" } : null);
				}}
			>
				<DropdownMenuTrigger asChild>
					<Button
						size="sm"
						disabled={disabled || !hasResume}
						className="disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
						aria-busy={preparing}
					>
						<DownloadIcon data-icon="inline-start" className="min-[360px]:max-sm:hidden" />
						<span className="sr-only min-[360px]:not-sr-only">Export</span>
						<ChevronDownIcon data-icon="inline-end" className="max-[359px]:hidden" />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-52">
					<DropdownMenuGroup>
						<DropdownMenuItem disabled={preparing} onSelect={() => void download("pdf")}>
							<DownloadIcon />
							Download PDF
						</DropdownMenuItem>
						<DropdownMenuItem disabled={!canPrint} onSelect={print}>
							<PrinterIcon />
							Print / save as PDF
						</DropdownMenuItem>
					</DropdownMenuGroup>
					<DropdownMenuSeparator />
					<DropdownMenuGroup>
						<DropdownMenuItem disabled={preparing} onSelect={() => void download("docx")}>
							<FileTextIcon />
							Word (.docx)
						</DropdownMenuItem>
						<DropdownMenuItem disabled={preparing} onSelect={() => void download("txt")}>
							<FileTextIcon />
							Plain text (.txt)
						</DropdownMenuItem>
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
			<div
				role="status"
				className="pointer-events-none absolute inset-e-0 top-full z-20 mt-2 w-max max-w-[calc(100vw-2rem)]"
			>
				{visibleStatus && (
					<div className="flex flex-col gap-2 rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-sm">
						<span className="flex items-center gap-2">
							{visibleStatus.phase === "started" ? (
								<>
									<CheckIcon aria-hidden="true" className="size-4 shrink-0" />
									Download started
								</>
							) : (
								<>
									{visibleStatus.phase === "preparing" ? "Preparing" : "Creating"}{" "}
									{formatLabels[visibleStatus.format]}…
								</>
							)}
						</span>
						{preparing && <span aria-hidden="true" className="export-progress-track" />}
					</div>
				)}
			</div>
		</div>
	);
}
