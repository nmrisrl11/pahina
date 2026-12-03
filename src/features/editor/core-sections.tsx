import { useCallback, useState } from "react";
import { useStore } from "zustand";
import { FieldGroup } from "@/components/ui/field";
import { BulletEditor, bulletListScope } from "@/features/editor/bullet-editor";
import { EditorField } from "@/features/editor/editor-controls";
import { EditorList, type EditItem, type ItemFieldsProps } from "@/features/editor/editor-list";
import { EntryFields, entryFieldId, type EntryField } from "@/features/editor/entry-fields";
import { SectionEditor, sectionListScope } from "@/features/editor/section-editor";
import type {
	BulletItem,
	EducationItem,
	ExperienceItem,
	ResumeSectionConfig,
	SkillGroupItem,
} from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

const experienceFields = [
	{ key: "role", label: "Role" },
	{ key: "company", label: "Company" },
	{ key: "employmentType", label: "Employment type" },
	{ key: "location", label: "Location" },
	{ key: "startDate", label: "Start date" },
	{ key: "endDate", label: "End date" },
] as const satisfies readonly EntryField<ExperienceItem>[];

const educationFields = [
	{ key: "institution", label: "Institution" },
	{ key: "degree", label: "Degree" },
	{ key: "location", label: "Location" },
	{ key: "startDate", label: "Start date" },
	{ key: "endDate", label: "End date" },
	{ key: "notes", label: "Notes", multiline: true },
] as const satisfies readonly EntryField<EducationItem>[];

const noExperience: readonly ExperienceItem[] = [];
const noSkills: readonly SkillGroupItem[] = [];
const noEducation: readonly EducationItem[] = [];
const roleLabel = (item: ExperienceItem) => item.role.trim() || item.company;
const skillLabel = (item: SkillGroupItem) => item.category;
const educationLabel = (item: EducationItem) => item.degree.trim() || item.institution;
const createRole = (): ExperienceItem => ({
	id: crypto.randomUUID(),
	role: "",
	company: "",
	employmentType: "",
	location: "",
	startDate: "",
	endDate: "",
	bullets: [],
	visible: true,
});
const createSkill = (): SkillGroupItem => ({
	id: crypto.randomUUID(),
	category: "",
	items: [],
	visible: true,
});
const createEducation = (): EducationItem => ({
	id: crypto.randomUUID(),
	institution: "",
	degree: "",
	location: "",
	startDate: "",
	endDate: "",
	notes: "",
	visible: true,
});
const editExperience: EditItem<ExperienceItem> = (change, key) =>
	editorStore.getState().editItems("experience", change, key);
const editSkills: EditItem<SkillGroupItem> = (change, key) =>
	editorStore.getState().editItems("skills", change, key);
const editEducation: EditItem<EducationItem> = (change, key) =>
	editorStore.getState().editItems("education", change, key);

function ExperienceFields({ item, scope, edit }: ItemFieldsProps<ExperienceItem>) {
	const roleId = item.id;
	const editBullet = useCallback<EditItem<BulletItem>>(
		(change, key) => {
			editorStore.getState().editRoleBullets(roleId, change, key);
		},
		[roleId],
	);

	return (
		<div className="flex flex-col gap-4">
			<EntryFields item={item} scope={scope} edit={edit} fields={experienceFields} />
			<BulletEditor
				items={item.bullets}
				scope={bulletListScope(scope, item.id)}
				edit={editBullet}
			/>
		</div>
	);
}

function matchesSkills(left: string[], right: string[]) {
	return left.length === right.length && left.every((skill, index) => skill === right[index]);
}

function SkillFields({ item, scope, edit }: ItemFieldsProps<SkillGroupItem>) {
	const [input, setInput] = useState<{ text: string; items: string[] }>();
	const categoryId = entryFieldId(scope, item.id, "category");
	const itemsId = entryFieldId(scope, item.id, "items");
	const displayed =
		input && matchesSkills(input.items, item.items) ? input.text : item.items.join(", ");

	return (
		<FieldGroup className="gap-3">
			<EditorField
				id={categoryId}
				label="Category"
				value={item.category}
				update={(category) =>
					edit({ type: "update", id: item.id, changes: { category } }, categoryId)
				}
			/>
			<EditorField
				id={itemsId}
				label="Skills"
				value={displayed}
				description="Separate skills with commas."
				onBlur={() => setInput(undefined)}
				update={(text) => {
					const items = text
						.split(",")
						.map((skill) => skill.trim())
						.filter(Boolean);
					setInput({ text, items });
					if (!matchesSkills(item.items, items))
						edit({ type: "update", id: item.id, changes: { items } }, itemsId);
				}}
			/>
		</FieldGroup>
	);
}

function EducationFields(props: ItemFieldsProps<EducationItem>) {
	return <EntryFields {...props} fields={educationFields} />;
}

export function ExperienceSection({ section }: { section: ResumeSectionConfig }) {
	const items = useStore(editorStore, ({ draft }) => draft?.experience ?? noExperience);
	return (
		<SectionEditor section={section}>
			<EditorList
				items={items}
				scope={sectionListScope(section)}
				noun="Role"
				labelFor={roleLabel}
				fields={ExperienceFields}
				edit={editExperience}
				create={createRole}
				collapsible
			/>
		</SectionEditor>
	);
}

export function SkillsSection({ section }: { section: ResumeSectionConfig }) {
	const items = useStore(editorStore, ({ draft }) => draft?.skills ?? noSkills);
	return (
		<SectionEditor section={section}>
			<EditorList
				items={items}
				scope={sectionListScope(section)}
				noun="Skill group"
				labelFor={skillLabel}
				fields={SkillFields}
				edit={editSkills}
				create={createSkill}
			/>
		</SectionEditor>
	);
}

export function EducationSection({ section }: { section: ResumeSectionConfig }) {
	const items = useStore(editorStore, ({ draft }) => draft?.education ?? noEducation);
	return (
		<SectionEditor section={section}>
			<EditorList
				items={items}
				scope={sectionListScope(section)}
				noun="Education entry"
				labelFor={educationLabel}
				fields={EducationFields}
				edit={editEducation}
				create={createEducation}
				collapsible
			/>
		</SectionEditor>
	);
}
