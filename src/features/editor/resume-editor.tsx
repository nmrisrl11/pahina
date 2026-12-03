import { PencilIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "zustand";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ContactSection, contactPanelId } from "@/features/editor/contact-section";
import {
	EducationSection,
	ExperienceSection,
	SkillsSection,
} from "@/features/editor/core-sections";
import { EditorDragContext } from "@/features/editor/editor-sortable";
import { editorId } from "@/features/editor/editor-controls";
import { AddOptionalSection, OptionalPanels } from "@/features/editor/optional-sections";
import { sectionPanelId } from "@/features/editor/section-editor";
import { SummarySection } from "@/features/editor/summary-section";
import {
	coreSectionTitles,
	isCoreSectionType,
	type CoreSectionType,
	type ResumeSectionConfig,
} from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import type { OptionalSection } from "@/stores/resume-edits";
import { uiStore } from "@/stores/ui-store";

const openByDefault = [contactPanelId];
const coreEditors = {
	summary: SummarySection,
	experience: ExperienceSection,
	skills: SkillsSection,
	education: EducationSection,
};
const coreTypes = Object.keys(coreSectionTitles) as CoreSectionType[];
const missingCore = Object.fromEntries(
	coreTypes.map((type) => [type, { id: "", title: coreSectionTitles[type], type, visible: false }]),
) as Record<CoreSectionType, ResumeSectionConfig>;
const fixedPanelIds = new Set([
	contactPanelId,
	...coreTypes.map((type) => sectionPanelId(missingCore[type])),
]);

export function ResumeEditor({ onRename }: { onRename: () => void }) {
	const title = useStore(editorStore, ({ draft }) => draft?.title);
	const resumeId = useStore(editorStore, ({ metadata }) => metadata?.id);
	const sections = useStore(editorStore, ({ draft }) => draft?.sectionOrder);
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const [open, setOpen] = useState(openByDefault);
	const request = useStore(uiStore, (state) => state.editorFocus);
	const openPanel = useCallback((panelId: string) => {
		const existing = new Set(editorStore.getState().draft?.sectionOrder.map(sectionPanelId));
		setOpen((current) => {
			const next = current.filter((id) => fixedPanelIds.has(id) || existing.has(id));
			return next.includes(panelId) ? next : [...next, panelId];
		});
	}, []);
	const optional =
		sections?.filter((section): section is OptionalSection => !isCoreSectionType(section.type)) ??
		[];

	const visiblePanelIds = new Set([...fixedPanelIds, ...optional.map(sectionPanelId)]);
	const activeRequest = request?.resumeId === resumeId ? request : null;
	const panels = open.filter((id) => visiblePanelIds.has(id));
	if (
		activeRequest &&
		visiblePanelIds.has(activeRequest.panelId) &&
		!panels.includes(activeRequest.panelId)
	) {
		panels.push(activeRequest.panelId);
	}

	useEffect(() => {
		if (!request) return;
		let frame = requestAnimationFrame(() => {
			if (editorStore.getState().metadata?.id !== request.resumeId) {
				uiStore.getState().clearEditorFocus(request);
				return;
			}

			const row = request.rowId && document.getElementById(request.rowId);
			const trigger = row
				? row.querySelector<HTMLButtonElement>("[data-editor-row-trigger]")
				: null;
			if (trigger?.getAttribute("aria-expanded") === "false") trigger.click();

			frame = requestAnimationFrame(() => {
				const field = request.fieldId ? document.getElementById(request.fieldId) : null;
				const fallback = document
					.getElementById(editorId("section", request.panelId))
					?.querySelector<HTMLButtonElement>('[data-slot="accordion-trigger"]');
				(field ?? trigger ?? fallback)?.focus();
				if (fallback) openPanel(request.panelId);
				uiStore.getState().clearEditorFocus(request);
			});
		});
		return () => cancelAnimationFrame(frame);
	}, [request, openPanel]);

	return (
		<section
			className="mx-auto flex w-full max-w-xl flex-col gap-5"
			aria-labelledby="resume-heading"
		>
			<div className="flex items-start justify-between gap-3">
				<h1
					id="resume-heading"
					className="min-w-0 font-display text-4xl leading-tight wrap-anywhere sm:text-5xl"
				>
					{title}
				</h1>
				<Button
					id="editor-rename"
					variant="ghost"
					size="icon"
					disabled={busy}
					aria-label="Rename active resume"
					onClick={onRename}
				>
					<PencilIcon />
				</Button>
			</div>
			<fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
				<legend className="sr-only">Resume editor</legend>
				<EditorDragContext>
					<Accordion type="multiple" value={panels} onValueChange={setOpen} className="border-t">
						<ContactSection />
						{coreTypes.map((type) => {
							const Editor = coreEditors[type];
							const section = sections?.find((item) => item.type === type) ?? missingCore[type];
							return <Editor key={type} section={section} />;
						})}
						<OptionalPanels sections={optional} />
					</Accordion>
				</EditorDragContext>
				<AddOptionalSection sections={optional} openPanel={openPanel} />
			</fieldset>
		</section>
	);
}
