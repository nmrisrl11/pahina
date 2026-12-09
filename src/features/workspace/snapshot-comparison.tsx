import { ChevronDownIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { InlineRichText } from "@/features/preview/inline-rich-text";
import { paperDimensions } from "@/features/preview/paper-size";
import {
	PreviewDocument,
	PreviewZoomControl,
	type PreviewZoom,
} from "@/features/preview/preview-pane";
import { useWideWorkspace } from "@/hooks/use-wide-workspace";
import { compareResumeSections } from "@/lib/resume-snapshot-comparison";
import { describeCoverLetters } from "@/lib/cover-letters";
import type { ResumeContent } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

function ChangeLabels({ changes }: { changes: readonly string[] }) {
	return changes.map((change) => (
		<span key={change} className="rounded-sm border bg-surface px-1.5 py-0.5 text-xs font-medium">
			{change}
		</span>
	));
}

function BulletText({ text }: { text: string }) {
	return text.trim() ? (
		<InlineRichText text={text} />
	) : (
		<span className="italic">Empty bullet</span>
	);
}

export function SnapshotComparison({ previous }: { previous: ResumeContent }) {
	const current = useStore(editorStore, (state) => state.draft);
	const wide = useWideWorkspace();
	const [version, setVersion] = useState<"before" | "after">("before");
	const [zoom, setZoom] = useState<PreviewZoom>("fit");
	const snapshotScroll = useRef<HTMLDivElement>(null);
	const currentScroll = useRef<HTMLDivElement>(null);
	const scrollPositions = useRef(new WeakMap<HTMLDivElement, { top: number; left: number }>());
	if (!current) return <p role="status">The current resume is unavailable.</p>;

	const showSnapshot = wide || version === "before";
	const fitWidth = Math.max(
		paperDimensions[previous.appearance.paperSize].width,
		paperDimensions[current.appearance.paperSize].width,
	);

	function syncScroll(source: HTMLDivElement, target: HTMLDivElement | null) {
		if (!target) return;
		const positions = scrollPositions.current;
		const previousPosition = positions.get(source);
		const { scrollTop: top, scrollLeft: left } = source;
		const verticalChange = previousPosition?.top !== top;
		const horizontalChange = previousPosition?.left !== left;
		if (!verticalChange && !horizontalChange) return;

		positions.set(source, { top, left });
		if (verticalChange) target.scrollTop = top;
		if (horizontalChange) target.scrollLeft = left;
		// Remember the clamped offset so the shorter sheet cannot pull the other pane back.
		positions.set(target, { top: target.scrollTop, left: target.scrollLeft });
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
				{!wide && (
					<ToggleGroup
						type="single"
						size="sm"
						variant="segment"
						spacing={1}
						value={version}
						aria-label="Comparison version"
						onValueChange={(value) => {
							if (value === "before" || value === "after") setVersion(value);
						}}
						className="**:pointer-coarse:h-9"
					>
						<ToggleGroupItem value="before">Before</ToggleGroupItem>
						<ToggleGroupItem value="after">After</ToggleGroupItem>
					</ToggleGroup>
				)}
				<PreviewZoomControl zoom={zoom} onZoomChange={setZoom} />
			</div>
			<div className="flex min-h-36 flex-1 divide-x overflow-hidden rounded-md border bg-surface-subtle">
				<PreviewDocument
					resume={showSnapshot ? previous : current}
					zoom={zoom}
					embedded
					comparison={{ fitWidth, label: showSnapshot ? "Snapshot" : "Current resume" }}
					scrollRef={snapshotScroll}
					onScroll={
						wide ? (event) => syncScroll(event.currentTarget, currentScroll.current) : undefined
					}
				/>
				{wide && (
					<PreviewDocument
						resume={current}
						zoom={zoom}
						embedded
						comparison={{ fitWidth, label: "Current resume" }}
						scrollRef={currentScroll}
						onScroll={(event) => syncScroll(event.currentTarget, snapshotScroll.current)}
					/>
				)}
			</div>
			<Collapsible className="shrink-0 rounded-md border bg-surface">
				<CollapsibleTrigger asChild>
					<Button
						variant="ghost"
						className="group w-full justify-between rounded-md px-3 pointer-coarse:min-h-11"
					>
						Content changes
						<ChevronDownIcon data-icon="inline-end" className="group-aria-expanded:rotate-180" />
					</Button>
				</CollapsibleTrigger>
				<CollapsibleContent className="border-t">
					<SnapshotChanges previous={previous} current={current} />
				</CollapsibleContent>
			</Collapsible>
		</div>
	);
}

function SnapshotChanges({
	previous,
	current,
}: {
	previous: ResumeContent;
	current: ResumeContent;
}) {
	const sections = useMemo(() => compareResumeSections(previous, current), [previous, current]);
	const olderLetters = useMemo(() => describeCoverLetters(previous), [previous]);
	const latestLetters = useMemo(() => describeCoverLetters(current), [current]);
	const lettersChanged = olderLetters !== latestLetters;
	if (!sections.length && !lettersChanged) {
		return <p className="px-3 py-2 text-muted-foreground">No section or bullet changes.</p>;
	}

	return (
		<div
			role="region"
			aria-label="Section and bullet changes"
			tabIndex={0}
			className="subtle-scrollbar max-h-[24dvh] overflow-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
		>
			<ul className="divide-y">
				{lettersChanged && (
					<li className="grid gap-1.5 p-3 sm:p-4">
						<h3 className="font-medium">Cover letters</h3>
						<dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1">
							<dt className="text-xs text-muted-foreground">Snapshot</dt>
							<dd dir="auto" className="wrap-anywhere whitespace-pre-wrap">
								{olderLetters || "No cover letters"}
							</dd>
							<dt className="text-xs text-muted-foreground">Current</dt>
							<dd dir="auto" className="wrap-anywhere whitespace-pre-wrap">
								{latestLetters || "No cover letters"}
							</dd>
						</dl>
					</li>
				)}
				{sections.map(
					({
						key,
						before,
						after,
						changes,
						titleChanged,
						visibilityChanged,
						contentChanged,
						groups,
					}) => (
						<li key={key} className="grid gap-3 p-3 sm:p-4">
							<div className="grid gap-1.5">
								<div className="flex flex-wrap items-center gap-2">
									<h3 dir="auto" className="min-w-0 font-medium wrap-anywhere">
										{after?.title ?? before?.title}
									</h3>
									<ChangeLabels changes={changes} />
								</div>
								{titleChanged && (
									<p className="wrap-anywhere text-muted-foreground">
										Previous heading <bdi className="text-foreground">{before?.title}</bdi>
									</p>
								)}
								{visibilityChanged && (
									<p className="text-muted-foreground">
										{after?.visible
											? "Section shown on the resume"
											: "Section hidden on the resume"}
									</p>
								)}
								{contentChanged && (
									<p className="text-muted-foreground">Section content changed.</p>
								)}
							</div>
							{groups.map(({ key: groupKey, title, bullets }) => (
								<div key={groupKey} className="grid gap-2 border-s ps-3">
									<h4 dir="auto" className="font-medium wrap-anywhere text-muted-foreground">
										{title}
									</h4>
									<ul className="grid gap-3" aria-label="Bullet changes">
										{bullets.map(
											({
												key: bulletKey,
												before: oldBullet,
												after: newBullet,
												changes: bulletChanges,
											}) => (
												<li key={bulletKey} className="grid gap-1">
													<div className="flex flex-wrap gap-1.5">
														<ChangeLabels changes={bulletChanges} />
													</div>
													{oldBullet && newBullet && oldBullet.text !== newBullet.text ? (
														<dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1">
															<dt className="text-xs text-muted-foreground">Snapshot</dt>
															<dd dir="auto" className="wrap-anywhere whitespace-pre-wrap">
																<BulletText text={oldBullet.text} />
															</dd>
															<dt className="text-xs text-muted-foreground">Current</dt>
															<dd dir="auto" className="wrap-anywhere whitespace-pre-wrap">
																<BulletText text={newBullet.text} />
															</dd>
														</dl>
													) : (
														<p dir="auto" className="wrap-anywhere whitespace-pre-wrap">
															<BulletText text={newBullet?.text ?? oldBullet?.text ?? ""} />
														</p>
													)}
													{oldBullet && newBullet && oldBullet.visible !== newBullet.visible && (
														<p className="text-xs text-muted-foreground">
															{newBullet.visible
																? "Bullet shown on the resume"
																: "Bullet hidden on the resume"}
														</p>
													)}
												</li>
											),
										)}
									</ul>
								</div>
							))}
						</li>
					),
				)}
			</ul>
		</div>
	);
}
