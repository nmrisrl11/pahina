import { shallow } from "zustand/shallow";
import {
	isCoreSectionType,
	type CoreSectionType,
	type ResumeContent,
	type ResumeSectionConfig,
} from "@/schemas/resume-schema";

type VisibleItem = { id: string; visible: boolean };

export type ItemEdit<
	Item extends VisibleItem,
	Editable extends keyof Item = Exclude<keyof Item, "id">,
> =
	| { type: "add"; item: Item }
	| { type: "update"; id: string; changes: Partial<Pick<Item, Editable>> }
	| { type: "toggle"; id: string }
	| { type: "remove"; id: string }
	| { type: "move"; id: string; beforeId: string | null };

export type OptionalSection = ResumeSectionConfig & {
	type: Exclude<ResumeSectionConfig["type"], CoreSectionType>;
};

export type OptionalSectionEdit = Exclude<
	ItemEdit<OptionalSection, "title" | "visible">,
	{ type: "move" }
>;

export function editItemList<Item extends VisibleItem>(
	items: Item[],
	edit: ItemEdit<Item>,
): Item[] {
	if (edit.type === "add") {
		return items.some(({ id }) => id === edit.item.id) ? items : [...items, edit.item];
	}

	const index = items.findIndex(({ id }) => id === edit.id);
	if (index === -1) return items;

	const item = items[index];
	switch (edit.type) {
		case "remove":
			return [...items.slice(0, index), ...items.slice(index + 1)];
		case "move": {
			const target =
				edit.beforeId === null ? items.length : items.findIndex(({ id }) => id === edit.beforeId);
			if (target === -1 || target === index || target === index + 1) return items;
			const result = items.slice();
			result.splice(index, 1);
			result.splice(target > index ? target - 1 : target, 0, item);
			return result;
		}
		case "toggle": {
			const result = items.slice();
			result[index] = { ...item, visible: !item.visible };
			return result;
		}
		case "update": {
			const updated = { ...item, ...edit.changes, id: item.id };
			if (shallow(item, updated)) return items;
			const result = items.slice();
			result[index] = updated;
			return result;
		}
	}
}

export function editOptionalSection(
	draft: ResumeContent,
	edit: OptionalSectionEdit,
): ResumeContent {
	if (edit.type === "add") {
		if (
			draft.sectionOrder.some(
				({ id, type }) => id === edit.item.id || (type !== "custom" && type === edit.item.type),
			)
		) {
			return draft;
		}
		return { ...draft, sectionOrder: [...draft.sectionOrder, edit.item] };
	}

	const section = draft.sectionOrder.find(({ id }) => id === edit.id);
	if (!section || isCoreSectionType(section.type)) return draft;
	const sectionOrder = editItemList(draft.sectionOrder, edit);
	if (sectionOrder === draft.sectionOrder) return draft;
	if (edit.type !== "remove") return { ...draft, sectionOrder };

	if (section.type === "projects") return { ...draft, sectionOrder, projects: [] };

	const { [edit.id]: _removedEntries, ...customSections } = draft.customSections;
	return { ...draft, sectionOrder, customSections };
}
