import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { paperDimensions } from "@/features/preview/paper-size";
import { loadResumeFonts } from "@/features/preview/resume-fonts";
import { ResumeSheet, type ResumeSheetContent } from "@/features/preview/resume-sheet";
import type { SheetPreset } from "@/schemas/resume-schema";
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
	onPrintReady: (preset: SheetPreset | null) => void;
};

const PreviewDocument = memo(function PreviewDocument({
	resume,
	onError,
	onPrintReady,
}: PreviewPaneProps & { resume: ResumeSheetContent }) {
	const zoom = useStore(uiStore, (state) => state.previewZoom);
	const { paperSize, preset } = resume.appearance;
	const paper = paperDimensions[paperSize];
	const viewportRef = useRef<HTMLDivElement>(null);
	const sheetRef = useRef<HTMLElement>(null);
	const [dimensions, setDimensions] = useState({ width: 0, sheetHeight: 0 });

	useLayoutEffect(() => {
		const viewport = viewportRef.current;
		const sheet = sheetRef.current;
		if (!viewport || !sheet) return;

		let frame = 0;
		const measure = () => {
			const width = viewport.clientWidth;
			const sheetHeight = sheet.offsetHeight;
			if (width === 0 || sheetHeight === 0) return;

			setDimensions((previous) =>
				width === previous.width && sheetHeight === previous.sheetHeight
					? previous
					: { width, sheetHeight },
			);
		};
		const observer = new ResizeObserver(() => {
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				measure();
			});
		});
		measure();
		observer.observe(viewport);
		observer.observe(sheet);
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
		};
	}, []);

	useEffect(() => {
		const sheet = sheetRef.current;
		if (!sheet) return;

		let current = true;
		void loadResumeFonts(sheet).then(
			() => {
				if (current) onPrintReady(preset);
			},
			(error: unknown) => {
				if (current) onError(error);
			},
		);
		return () => {
			current = false;
			onPrintReady(null);
		};
	}, [onError, onPrintReady, preset]);

	const scale =
		zoom === "fit" ? Math.min(1, (dimensions.width || paper.width) / paper.width) : zoom / 100;
	const height = Math.max(paper.height, dimensions.sheetHeight);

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
				<div className="flex items-baseline gap-2">
					<h2 id="preview-heading" className="text-sm font-medium">
						Preview
					</h2>
					<span className="font-mono text-xs text-muted-foreground">
						{paperSize === "letter" ? "Letter" : "A4"}
					</span>
				</div>
				<ToggleGroup
					type="single"
					size="sm"
					variant="outline"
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
				className="resume-preview-scroll min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain px-4 py-7 sm:px-7 sm:py-9"
				data-resume-print-flow="true"
				role="region"
				aria-label="Scrollable resume preview"
				tabIndex={0}
			>
				<div ref={viewportRef} data-resume-print-flow="true">
					<div
						className="resume-preview-frame"
						style={{ width: paper.width * scale, height: height * scale }}
						data-resume-print-flow="true"
					>
						<div
							className="resume-preview-canvas"
							style={{ transform: `scale(${scale})` }}
							data-resume-print-flow="true"
						>
							<ResumeSheet ref={sheetRef} resume={resume} />
						</div>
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
