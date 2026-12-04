import { EllipsisIcon, PencilIcon } from "lucide-react";
import { useRef, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FieldGroup } from "@/components/ui/field";
import {
	editorId,
	EditorField,
	EditorPanel,
	VisibilityButton,
} from "@/features/editor/editor-controls";
import { documentSectionTitle } from "@/lib/resume-document";
import { isCoreSectionType, type ResumeSectionConfig } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

export const sectionTitleFieldId = (id: string) => editorId("field", "section", id, "title");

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
	title = documentSectionTitle(section),
	children,
	actions,
	confirmation,
	menuItems,
	menuTriggerRef,
	onMenuClose,
}: {
	section: ResumeSectionConfig;
	title?: string;
	children: ReactNode;
	actions?: ReactNode;
	confirmation?: ReactNode;
	menuItems?: ReactNode;
	menuTriggerRef?: Ref<HTMLButtonElement>;
	onMenuClose?: (event: Event) => void;
}) {
	const { type, id } = section;
	const panelId = sectionPanelId(section);
	const titleId = sectionTitleFieldId(id);
	const renaming = useRef(false);

	function focusHeading() {
		const resumeId = editorStore.getState().metadata?.id;
		if (!resumeId) return;
		renaming.current = true;
		uiStore
			.getState()
			.requestEditorFocus({ resumeId, panelId, fieldId: titleId, selectText: true });
	}

	return (
		<EditorPanel
			sectionId={panelId}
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
					{id && (
						<DropdownMenu modal={false}>
							<DropdownMenuTrigger asChild>
								<Button
									ref={menuTriggerRef}
									variant="ghost"
									size="icon"
									aria-label={`Section actions for ${title}`}
								>
									<EllipsisIcon />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent
								align="end"
								onCloseAutoFocus={(event) => {
									if (renaming.current) {
										renaming.current = false;
										event.preventDefault();
									} else {
										onMenuClose?.(event);
									}
								}}
							>
								<DropdownMenuGroup>
									<DropdownMenuItem onSelect={focusHeading}>
										<PencilIcon />
										Rename section
									</DropdownMenuItem>
								</DropdownMenuGroup>
								{menuItems}
							</DropdownMenuContent>
						</DropdownMenu>
					)}
				</>
			}
		>
			<div className="flex flex-col gap-4">
				{id && (
					<FieldGroup>
						<EditorField
							id={titleId}
							label="Section heading"
							value={section.title}
							update={(value) => editorStore.getState().setSectionTitle(id, value, titleId)}
						/>
					</FieldGroup>
				)}
				{children}
			</div>
		</EditorPanel>
	);
}
