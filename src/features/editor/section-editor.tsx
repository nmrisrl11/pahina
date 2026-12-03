import type { ReactNode } from "react";
import { editorId, EditorPanel, VisibilityButton } from "@/features/editor/editor-controls";
import {
	coreSectionTitles,
	isCoreSectionType,
	type ResumeSectionConfig,
} from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

export function sectionPanelId(section: ResumeSectionConfig) {
	return isCoreSectionType(section.type)
		? editorId("panel", "core", section.type)
		: editorId("panel", "optional", section.id);
}

export function sectionListScope(section: ResumeSectionConfig) {
	return isCoreSectionType(section.type)
		? editorId("list", "core", section.type)
		: editorId("list", "optional", section.id);
}

export function SectionEditor({
	section,
	children,
	actions,
	confirmation,
}: {
	section: ResumeSectionConfig;
	children: ReactNode;
	actions?: ReactNode;
	confirmation?: ReactNode;
}) {
	const { type, id } = section;
	const title =
		section.title.trim() || (isCoreSectionType(type) ? coreSectionTitles[type] : "Custom section");

	return (
		<EditorPanel
			sectionId={sectionPanelId(section)}
			title={title}
			confirmation={confirmation}
			actions={
				<>
					{!section.visible && <span className="text-xs text-muted-foreground">Hidden</span>}
					<VisibilityButton
						label={title}
						visible={section.visible}
						onToggle={() => {
							const editor = editorStore.getState();
							if (id) editor.toggleSection(id);
							else if (isCoreSectionType(type)) editor.showCoreSection(type);
						}}
					/>
					{actions}
				</>
			}
		>
			{children}
		</EditorPanel>
	);
}
