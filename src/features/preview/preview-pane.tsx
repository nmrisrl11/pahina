import { memo, type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { measurePagination, type PreviewPagination } from "@/features/preview/pagination";
import { paperDimensions } from "@/features/preview/paper-size";
import { ResumeSheet, type ResumeSheetContent } from "@/features/preview/resume-sheet";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

function selectSheet({
	draft,
}: ReturnType<typeof editorStore.getState>): ResumeSheetContent | null {
	if (!draft) return null;
	const { title: _title, ...sheet } = draft;
	return sheet;
}

type PreviewPaneProps = {
	onError: (error: unknown) => void;
};

const pageGap = 28;

const PreviewDocument = memo(function PreviewDocument({
	resume,
	onError,
}: PreviewPaneProps & { resume: ResumeSheetContent }) {
	const zoom = useStore(uiStore, (state) => state.previewZoom);
	const mode = useStore(uiStore, (state) => state.mode);
	const { paperSize } = resume.appearance;
	const paper = paperDimensions[paperSize];
	const viewportRef = useRef<HTMLDivElement>(null);
	const sheetRef = useRef<HTMLElement>(null);
	const scheduleRef = useRef<((remeasure: boolean, contentChanged?: boolean) => void) | null>(null);
	const measureRef = useRef<(() => void) | null>(null);
	const [dimensions, setDimensions] = useState({ width: 0, sheetHeight: 0 });
	const [pagination, setPagination] = useState<PreviewPagination | null>(null);

	useLayoutEffect(() => {
		const viewport = viewportRef.current;
		const sheet = sheetRef.current;
		if (!viewport || !sheet) return;

		let frame = 0;
		let pagesChanged = true;
		let invalidate = false;
		let shiftedBlocks = new Set<HTMLElement>();
		const applyPageOffsets = (plan: PreviewPagination) => {
			const shifted = new Set<HTMLElement>();
			if (plan.breaks.length && plan.breaks.every(({ beforeBlock }) => beforeBlock !== null)) {
				const blocks = sheet.querySelectorAll<HTMLElement>("[data-resume-block]");
				let pageIndex = 0;
				let offset = 0;
				for (const [index, block] of blocks.entries()) {
					const next = plan.breaks[pageIndex];
					if (next?.beforeBlock === index) {
						pageIndex += 1;
						offset = pageIndex * plan.paperHeight + plan.marginTop - next.offset;
					}
					if (pageIndex === 0) continue;
					block.style.setProperty(
						"--resume-page-position",
						`0 calc(${offset}px + ${pageIndex} * var(--resume-preview-gap))`,
					);
					shifted.add(block);
				}
			}
			for (const block of shiftedBlocks) {
				if (!shifted.has(block)) block.style.removeProperty("--resume-page-position");
			}
			shiftedBlocks = shifted;
		};
		const measure = () => {
			const width = viewport.clientWidth;
			const sheetHeight = sheet.offsetHeight;
			if (width === 0 || sheetHeight === 0) {
				if (invalidate) {
					setPagination(null);
					uiStore.getState().setPageEstimate(null);
				}
				invalidate = false;
				return;
			}

			setDimensions((previous) =>
				width === previous.width && sheetHeight === previous.sheetHeight
					? previous
					: { width, sheetHeight },
			);
			if (!pagesChanged) return;

			pagesChanged = false;
			invalidate = false;
			const next = measurePagination(sheet);
			applyPageOffsets(next);
			setPagination((previous) =>
				previous?.pageCount === next.pageCount &&
				previous.paperHeight === next.paperHeight &&
				previous.marginTop === next.marginTop &&
				previous.lastPageLineCount === next.lastPageLineCount &&
				previous.breaks.every(
					({ offset, beforeBlock }, index) =>
						beforeBlock === next.breaks[index].beforeBlock &&
						Math.abs(offset - next.breaks[index].offset) < 0.5,
				)
					? previous
					: next,
			);
			uiStore
				.getState()
				.setPageEstimate({ pageCount: next.pageCount, lastPageLineCount: next.lastPageLineCount });
		};
		const schedule = (remeasure: boolean, contentChanged = false) => {
			pagesChanged ||= remeasure;
			invalidate ||= contentChanged;
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				measure();
			});
		};
		const observer = new ResizeObserver((entries) =>
			schedule(entries.some(({ target }) => target === sheet)),
		);
		const onFontsReady = () => schedule(true);
		scheduleRef.current = schedule;
		measureRef.current = measure;
		observer.observe(viewport);
		observer.observe(sheet);
		document.fonts.addEventListener("loadingdone", onFontsReady);
		return () => {
			observer.disconnect();
			document.fonts.removeEventListener("loadingdone", onFontsReady);
			cancelAnimationFrame(frame);
			for (const block of shiftedBlocks) block.style.removeProperty("--resume-page-position");
			scheduleRef.current = null;
			measureRef.current = null;
			uiStore.getState().setPageEstimate(null);
		};
	}, []);

	useLayoutEffect(() => {
		measureRef.current?.();
	}, [mode]);

	useLayoutEffect(() => {
		scheduleRef.current?.(true, true);
	}, [resume]);

	const scale =
		zoom === "fit" ? Math.min(1, (dimensions.width || paper.width) / paper.width) : zoom / 100;
	const paged = pagination && pagination.breaks.every(({ beforeBlock }) => beforeBlock !== null);
	const pageHeight = (pagination?.paperHeight ?? paper.height) * scale;
	const height = paged
		? pagination.pageCount * pageHeight + (pagination.pageCount - 1) * pageGap
		: Math.max(paper.height, dimensions.sheetHeight) * scale;

	return (
		<section
			className="flex min-h-0 min-w-0 flex-1 flex-col"
			aria-labelledby="preview-heading"
			data-resume-print-flow="true"
		>
			<header
				className="flex flex-wrap items-center justify-between gap-3 border-b bg-surface px-4 py-2.5 sm:px-6"
				data-print-hide="true"
			>
				<div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
					<h2 id="preview-heading" className="text-sm font-medium">
						Preview
					</h2>
					<span className="font-mono text-xs text-muted-foreground">
						{paperSize === "letter" ? "Letter" : "A4"}
					</span>
					{pagination && (
						<span
							className="font-mono text-xs text-muted-foreground"
							title={paged ? undefined : "Estimated page count"}
							role="status"
						>
							· {pagination.pageCount} {pagination.pageCount === 1 ? "page" : "pages"}
						</span>
					)}
					{pagination && !paged && (
						<span className="text-xs text-muted-foreground">
							Long content may split differently in print.
						</span>
					)}
				</div>
				<ToggleGroup
					type="single"
					size="sm"
					variant="segment"
					spacing={1}
					className="max-w-full flex-wrap **:pointer-coarse:h-9"
					aria-label="Preview zoom"
					value={String(zoom)}
					onValueChange={(value) => {
						if (value === "fit" || value === "75" || value === "100") {
							void uiStore
								.getState()
								.setPreviewZoom(value === "fit" ? "fit" : value === "75" ? 75 : 100)
								.catch(onError);
						}
					}}
				>
					<ToggleGroupItem value="fit">Fit</ToggleGroupItem>
					<ToggleGroupItem value="75">75%</ToggleGroupItem>
					<ToggleGroupItem value="100">100%</ToggleGroupItem>
				</ToggleGroup>
			</header>
			<div
				id="resume-preview-scroll"
				className="resume-preview-scroll subtle-scrollbar min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain py-7 ps-4 pe-7 sm:py-9 sm:ps-7 sm:pe-16"
				data-resume-print-flow="true"
				role="region"
				aria-label="Scrollable resume preview"
				tabIndex={0}
			>
				<div ref={viewportRef} data-resume-print-flow="true">
					<div
						className="resume-preview-frame"
						data-paged={paged || undefined}
						style={{ width: paper.width * scale, height }}
						data-resume-print-flow="true"
					>
						{paged &&
							Array.from({ length: pagination.pageCount }, (_, index) => (
								<div
									key={index}
									className="resume-preview-page"
									style={{ top: index * (pageHeight + pageGap), height: pageHeight }}
									aria-hidden="true"
									data-print-hide="true"
								>
									{pagination.pageCount > 1 && (
										<span className="resume-preview-page-label font-mono text-xs text-muted-foreground">
											Page {index + 1}
										</span>
									)}
								</div>
							))}
						<div className="absolute inset-0 overflow-clip" data-resume-print-flow="true">
							<div
								className="resume-preview-canvas"
								style={
									{
										transform: `scale(${scale})`,
										"--resume-preview-gap": `${pageGap / scale}px`,
									} as CSSProperties
								}
								data-resume-print-flow="true"
							>
								<ResumeSheet ref={sheetRef} resume={resume} />
							</div>
						</div>
						{!paged &&
							pagination?.breaks.map(({ offset }, index) => (
								<div
									key={offset}
									className="resume-page-guide"
									style={{ top: offset * scale }}
									aria-hidden="true"
									data-print-hide="true"
								>
									<span className="resume-page-guide-label rounded-sm border bg-surface px-1 font-mono text-xs text-muted-foreground">
										<span className="hidden sm:inline">Page </span>
										{index + 2}
									</span>
								</div>
							))}
					</div>
				</div>
			</div>
		</section>
	);
});

export function PreviewPane(props: PreviewPaneProps) {
	const resume = useStore(editorStore, useShallow(selectSheet));
	return resume && <PreviewDocument {...props} resume={resume} />;
}
