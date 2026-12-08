import { ChevronDownIcon, ChevronUpIcon, LockKeyholeIcon } from "lucide-react";
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	EditorDragContext,
	EditorSortableItem,
	EditorSortableList,
	getDropPosition,
} from "@/features/editor/editor-sortable";
import { documentSectionTitle } from "@/lib/resume-document";
import type { ResumeSectionConfig } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

export const sectionOrderEditorId = "section-order-editor";
const scope = "resume-section-order";

function moveSection(id: string, beforeId: string | null) {
	editorStore.getState().moveSection(id, beforeId);
}

export const SectionOrderEditor = memo(function SectionOrderEditor({
	sections,
}: {
	sections: readonly ResumeSectionConfig[];
}) {
	const ids = useMemo(() => sections.map(({ id }) => id), [sections]);
	const [announcement, setAnnouncement] = useState("");
	const lastMoveButton = useRef<HTMLButtonElement | null>(null);

	useLayoutEffect(() => {
		lastMoveButton.current?.focus({ preventScroll: true });
		lastMoveButton.current = null;
	}, [sections]);

	function moveByStep(index: number, step: number, button: HTMLButtonElement) {
		const target = ids[index + step];
		if (!target) return;
		const section = sections[index];
		const position = getDropPosition(ids, section.id, target);
		if (!position) return;
		lastMoveButton.current = button;
		moveSection(section.id, position.beforeId);
		setAnnouncement(
			`Moved ${documentSectionTitle(section)} to position ${position.index + 1} of ${ids.length}.`,
		);
	}

	return (
		<div className="rounded-lg border bg-surface">
			<p className="px-3 py-2.5 text-sm text-muted-foreground">
				Drag a grip or use the arrows. Preview and exports follow this order.
			</p>
			<div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 border-t bg-surface-subtle px-3 py-2">
				<span className="flex items-center gap-2 text-sm font-medium">
					<LockKeyholeIcon aria-hidden="true" className="size-4 text-muted-foreground" />
					Header &amp; Contact
				</span>
				<span className="text-xs text-muted-foreground">Fixed first</span>
			</div>
			<EditorDragContext>
				<EditorSortableList scope={scope} items={ids}>
					<ol aria-label="Section order" className="divide-y border-t">
						{sections.map((section, index) => {
							const label = documentSectionTitle(section);
							return (
								<EditorSortableItem
									key={section.id}
									as="li"
									scope={scope}
									itemId={section.id}
									items={ids}
									label={label}
									move={moveSection}
									className="flex min-h-12 items-center gap-1 px-1 py-0.5"
								>
									{(handle) => (
										<>
											{handle}
											<div className="min-w-0 flex-1 ps-1 text-sm font-medium wrap-anywhere">
												<span dir="auto">{label}</span>
												{!section.visible && (
													<span className="ms-2 text-xs font-normal text-muted-foreground">
														Hidden
													</span>
												)}
											</div>
											{([-1, 1] as const).map((step) => {
												const Icon = step === -1 ? ChevronUpIcon : ChevronDownIcon;
												const direction = step === -1 ? "up" : "down";
												return (
													<Button
														key={step}
														type="button"
														variant="ghost"
														size="icon"
														aria-label={`Move ${label} ${direction}`}
														aria-disabled={!ids[index + step]}
														className="aria-disabled:opacity-50 pointer-coarse:size-11"
														onClick={(event) => moveByStep(index, step, event.currentTarget)}
													>
														<Icon />
													</Button>
												);
											})}
										</>
									)}
								</EditorSortableItem>
							);
						})}
					</ol>
				</EditorSortableList>
			</EditorDragContext>
			<p role="status" className="sr-only">
				{announcement}
			</p>
		</div>
	);
});
