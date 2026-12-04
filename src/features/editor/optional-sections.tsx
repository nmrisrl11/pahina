import { EllipsisIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef } from "react";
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
import { FieldGroup } from "@/components/ui/field";
import { BulletEditor, bulletListScope } from "@/features/editor/bullet-editor";
import { editorId, EditorField, useEditorFocus } from "@/features/editor/editor-controls";
import { EditorList, type EditItem, type ItemFieldsProps } from "@/features/editor/editor-list";
import { EditorSortableItem, EditorSortableList } from "@/features/editor/editor-sortable";
import { EntryFields, type EntryField } from "@/features/editor/entry-fields";
import { InlineRemove, useInlineRemove } from "@/features/editor/inline-remove";
import { SectionEditor, sectionListScope, sectionPanelId } from "@/features/editor/section-editor";
import { getResumeLinkHref } from "@/lib/resume-link";
import type { BulletItem, CustomEntryItem, ProjectItem } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import type { OptionalSection } from "@/stores/resume-edits";
import { uiStore } from "@/stores/ui-store";

const sectionNames = {
	projects: "Projects",
	certifications: "Certifications",
	languages: "Languages",
	custom: "Custom section",
};
const sectionOptions = Object.entries(sectionNames) as [OptionalSection["type"], string][];
const addSectionId = editorId("add", "optional-section");
const optionalOrderScope = editorId("list", "optional-sections");
export const optionalTitleId = (id: string) => editorId("field", "optional-section", id, "title");

const projectFields = [
	{ key: "name", label: "Project name" },
	{ key: "urlLabel", label: "Project link label" },
	{ key: "url", label: "Project URL", inputMode: "url", validate: validateProjectUrl },
	{ key: "summary", label: "Project summary", multiline: true },
] as const satisfies readonly EntryField<ProjectItem>[];

function validateProjectUrl(value: string) {
	if (value.trim() && !getResumeLinkHref(value)) return "Use a complete HTTPS or email link.";
}

const customFields = {
	certifications: [
		{ key: "title", label: "Certification name" },
		{ key: "subtitle", label: "Issuer" },
		{ key: "date", label: "Date" },
	],
	languages: [
		{ key: "title", label: "Language" },
		{ key: "subtitle", label: "Proficiency" },
		{ key: "date", label: "Assessment date" },
	],
	custom: [
		{ key: "title", label: "Entry title" },
		{ key: "subtitle", label: "Subtitle" },
		{ key: "date", label: "Date" },
	],
} as const satisfies Record<
	Exclude<OptionalSection["type"], "projects">,
	readonly EntryField<CustomEntryItem>[]
>;

const customNouns = { certifications: "Certification", languages: "Language", custom: "Entry" };
const CustomSectionContext = createContext<{ id: string; type: keyof typeof customFields } | null>(
	null,
);

const noProjects: ProjectItem[] = [];
const noEntries: CustomEntryItem[] = [];
const createProject = (): ProjectItem => ({
	id: crypto.randomUUID(),
	name: "",
	summary: "",
	highlights: [],
	visible: true,
});
const createEntry = (): CustomEntryItem => ({
	id: crypto.randomUUID(),
	title: "",
	bullets: [],
	visible: true,
});
const projectLabel = (item: ProjectItem) => item.name;
const entryLabel = (item: CustomEntryItem) => item.title;
const editProjects: EditItem<ProjectItem> = (change, key) =>
	editorStore.getState().editItems("projects", change, key);

function ProjectFields(props: ItemFieldsProps<ProjectItem>) {
	const id = props.item.id;
	const edit = useCallback<EditItem<BulletItem>>(
		(change, key) => editorStore.getState().editProjectHighlights(id, change, key),
		[id],
	);
	return (
		<div className="flex flex-col gap-4">
			<EntryFields {...props} fields={projectFields} />
			<BulletEditor
				items={props.item.highlights}
				scope={bulletListScope(props.scope, id)}
				edit={edit}
			/>
		</div>
	);
}

function CustomFields(props: ItemFieldsProps<CustomEntryItem>) {
	const section = useContext(CustomSectionContext);
	const sectionId = section?.id;
	const itemId = props.item.id;
	const edit = useCallback<EditItem<BulletItem>>(
		(change, key) => {
			if (sectionId) editorStore.getState().editCustomBullets(sectionId, itemId, change, key);
		},
		[sectionId, itemId],
	);
	if (!section) return null;
	return (
		<div className="flex flex-col gap-4">
			<EntryFields {...props} fields={customFields[section.type]} />
			<BulletEditor
				items={props.item.bullets}
				scope={bulletListScope(props.scope, itemId)}
				edit={edit}
			/>
		</div>
	);
}

function Projects({ scope }: { scope: string }) {
	const items = useStore(editorStore, ({ draft }) => draft?.projects ?? noProjects);
	return (
		<EditorList
			items={items}
			scope={scope}
			noun="Project"
			labelFor={projectLabel}
			fields={ProjectFields}
			edit={editProjects}
			create={createProject}
			collapsible
		/>
	);
}

function CustomEntries({
	id,
	type,
	scope,
}: {
	id: string;
	type: keyof typeof customFields;
	scope: string;
}) {
	const items = useStore(editorStore, ({ draft }) =>
		draft && Object.hasOwn(draft.customSections, id) ? draft.customSections[id] : noEntries,
	);
	const edit = useCallback<EditItem<CustomEntryItem>>(
		(change, key) => editorStore.getState().editCustomEntries(id, change, key),
		[id],
	);
	const section = useMemo(() => ({ id, type }), [id, type]);
	return (
		<CustomSectionContext value={section}>
			<EditorList
				items={items}
				scope={scope}
				noun={customNouns[type]}
				labelFor={entryLabel}
				fields={CustomFields}
				edit={edit}
				create={createEntry}
				collapsible
			/>
		</CustomSectionContext>
	);
}

function OptionalPanel({
	section,
	order,
	index,
	onRemove,
}: {
	section: OptionalSection;
	order: string[];
	index: number;
	onRemove: (id: string) => void;
}) {
	const { id, type } = section;
	const scope = sectionListScope(section);
	const label = section.title.trim() || sectionNames[type];
	const titleId = optionalTitleId(id);
	const previous = order[index - 1];
	const following = order[index + 1];
	const removal = useInlineRemove();
	const renaming = useRef(false);

	return (
		<EditorSortableItem
			as="div"
			scope={optionalOrderScope}
			itemId={id}
			items={order}
			label={label}
			move={moveOptionalSection}
		>
			{(handle) => (
				<SectionEditor
					section={{ ...section, title: label }}
					actions={
						<>
							{handle}
							<DropdownMenu modal={false}>
								<DropdownMenuTrigger asChild>
									<Button
										ref={removal.trigger}
										variant="ghost"
										size="icon"
										aria-label={`Section actions for ${label}`}
									>
										<EllipsisIcon />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent
									align="end"
									onCloseAutoFocus={(event) => {
										if (renaming.current) event.preventDefault();
										renaming.current = false;
										removal.onMenuClose(event);
									}}
								>
									<DropdownMenuGroup>
										<DropdownMenuItem
											onSelect={() => {
												const resumeId = editorStore.getState().metadata?.id;
												if (!resumeId) return;
												renaming.current = true;
												uiStore.getState().requestEditorFocus({
													resumeId,
													panelId: sectionPanelId(section),
													fieldId: titleId,
													selectText: true,
												});
											}}
										>
											<PencilIcon />
											Rename section
										</DropdownMenuItem>
										<DropdownMenuItem
											disabled={!previous}
											onSelect={() => {
												if (previous) moveOptionalSection(id, previous);
											}}
										>
											Move up
										</DropdownMenuItem>
										<DropdownMenuItem
											disabled={!following}
											onSelect={() => moveOptionalSection(id, order[index + 2] ?? null)}
										>
											Move down
										</DropdownMenuItem>
									</DropdownMenuGroup>
									<DropdownMenuSeparator />
									<DropdownMenuGroup>
										<DropdownMenuItem variant="destructive" onSelect={removal.request}>
											<Trash2Icon />
											Remove section
										</DropdownMenuItem>
									</DropdownMenuGroup>
								</DropdownMenuContent>
							</DropdownMenu>
						</>
					}
					confirmation={
						removal.open && (
							<InlineRemove
								label={label}
								action="Remove section"
								cancelRef={removal.cancel}
								onCancel={removal.cancelAndRestore}
								onDismiss={removal.dismiss}
								onRemove={() => onRemove(id)}
							/>
						)
					}
				>
					<div className="flex flex-col gap-4">
						<FieldGroup>
							<EditorField
								id={titleId}
								label="Section heading"
								value={section.title}
								update={(title) => {
									editorStore
										.getState()
										.editOptionalSections({ type: "update", id, changes: { title } }, titleId);
								}}
							/>
						</FieldGroup>
						{type === "projects" ? (
							<Projects scope={scope} />
						) : (
							<CustomEntries id={id} type={type} scope={scope} />
						)}
					</div>
				</SectionEditor>
			)}
		</EditorSortableItem>
	);
}

export function OptionalPanels({ sections }: { sections: readonly OptionalSection[] }) {
	const order = useMemo(() => sections.map(({ id }) => id), [sections]);
	const focus = useEditorFocus();
	const remove = useCallback(
		(id: string) => {
			editorStore.getState().editOptionalSections({ type: "remove", id });
			focus(addSectionId);
		},
		[focus],
	);
	return (
		<EditorSortableList scope={optionalOrderScope} items={order}>
			{sections.map((section, index) => (
				<OptionalPanel
					key={section.id}
					section={section}
					order={order}
					index={index}
					onRemove={remove}
				/>
			))}
		</EditorSortableList>
	);
}

function moveOptionalSection(id: string, beforeId: string | null) {
	editorStore.getState().editOptionalSections({ type: "move", id, beforeId });
}

export function AddOptionalSection({
	sections,
	openPanel,
}: {
	sections: readonly OptionalSection[];
	openPanel: (panelId: string) => void;
}) {
	const focus = useEditorFocus();
	const adding = useRef(false);
	return (
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger asChild>
				<Button id={addSectionId} variant="supporting" className="self-start">
					<PlusIcon data-icon="inline-start" />
					Add section
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				onCloseAutoFocus={(event) => {
					if (adding.current) event.preventDefault();
					adding.current = false;
				}}
			>
				<DropdownMenuGroup>
					{sectionOptions.map(([type, label]) => (
						<DropdownMenuItem
							key={type}
							disabled={type !== "custom" && sections.some((section) => section.type === type)}
							onSelect={() => {
								const item: OptionalSection = {
									id: crypto.randomUUID(),
									type,
									title: type === "custom" ? "Additional Information" : label,
									visible: true,
								};
								adding.current = true;
								editorStore.getState().editOptionalSections({ type: "add", item });
								openPanel(sectionPanelId(item));
								focus(optionalTitleId(item.id));
							}}
						>
							{label}
						</DropdownMenuItem>
					))}
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
