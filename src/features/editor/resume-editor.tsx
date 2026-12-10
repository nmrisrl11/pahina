import { CheckIcon, ListOrderedIcon } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useStore } from "zustand";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ContactSection, contactPanelId } from "@/features/editor/contact-section";
import {
	EducationSection,
	ExperienceSection,
	SkillsSection,
} from "@/features/editor/core-sections";
import { editorId, OpenEditorPanels } from "@/features/editor/editor-controls";
import { EditorDragContext } from "@/features/editor/editor-sortable";
import { AddOptionalSection, OptionalPanel } from "@/features/editor/optional-sections";
import { ResumeTitle } from "@/features/editor/resume-title";
import { sectionPanelId } from "@/features/editor/section-editor";
import { SectionOrderEditor, sectionOrderEditorId } from "@/features/editor/section-order-editor";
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
const noSections: readonly ResumeSectionConfig[] = [];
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

const ResumeSectionPanel = memo(function ResumeSectionPanel({
	section,
}: {
	section: ResumeSectionConfig;
}) {
	if (isCoreSectionType(section.type)) {
		const Editor = coreEditors[section.type];
		return <Editor section={section} />;
	}
	return <OptionalPanel section={section} />;
});

export function ResumeEditor() {
	const resumeId = useStore(editorStore, ({ metadata }) => metadata?.id);
	const sections = useStore(editorStore, ({ draft }) => draft?.sectionOrder ?? noSections);
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const [open, setOpen] = useState(openByDefault);
	const [reordering, setReordering] = useState(false);
	const request = useStore(uiStore, (state) => state.editorFocus);
	const openPanel = useCallback((panelId: string) => {
		const existing = new Set(editorStore.getState().draft?.sectionOrder.map(sectionPanelId));
		setOpen((current) => {
			const next = current.filter((id) => fixedPanelIds.has(id) || existing.has(id));
			return next.includes(panelId) ? next : [...next, panelId];
		});
	}, []);
	const { orderedPanels, optional, visiblePanelIds } = useMemo(() => {
		const optional = sections.filter(
			(section): section is OptionalSection => !isCoreSectionType(section.type),
		);
		const present = new Set(sections.map(({ type }) => type));
		return {
			orderedPanels: [
				...sections,
				...coreTypes.filter((type) => !present.has(type)).map((type) => missingCore[type]),
			],
			optional,
			visiblePanelIds: new Set([...fixedPanelIds, ...optional.map(sectionPanelId)]),
		};
	}, [sections]);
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
			setReordering(false);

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
				if (request.selectText && field instanceof HTMLInputElement) field.select();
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
			<ResumeTitle resumeId={resumeId} busy={busy} />
			<fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
				<legend className="sr-only">Resume editor</legend>
				<div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
					<h2 className="text-sm font-semibold">{reordering ? "Section order" : "Sections"}</h2>
					{(sections.length > 1 || reordering) && (
						<Button
							type="button"
							variant={reordering ? "secondary" : "ghost"}
							className="pointer-coarse:min-h-11"
							aria-expanded={reordering}
							aria-controls={sectionOrderEditorId}
							onClick={() => setReordering((current) => !current)}
						>
							{reordering ? (
								<CheckIcon data-icon="inline-start" />
							) : (
								<ListOrderedIcon data-icon="inline-start" />
							)}
							{reordering ? "Done reordering" : "Reorder sections"}
						</Button>
					)}
				</div>
				<div id={sectionOrderEditorId} hidden={!reordering}>
					{reordering && <SectionOrderEditor sections={sections} />}
				</div>
				<div className={reordering ? "hidden" : "flex min-w-0 flex-col gap-3"}>
					<EditorDragContext>
						<Accordion type="multiple" value={panels} onValueChange={setOpen} className="border-t">
							<OpenEditorPanels value={panels}>
								<ContactSection />
								{orderedPanels.map((section) => (
									<ResumeSectionPanel key={sectionPanelId(section)} section={section} />
								))}
							</OpenEditorPanels>
						</Accordion>
					</EditorDragContext>
					<AddOptionalSection sections={optional} openPanel={openPanel} />
				</div>
			</fieldset>
		</section>
	);
}
