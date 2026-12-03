import { FieldGroup } from "@/components/ui/field";
import { editorId, EditorField } from "@/features/editor/editor-controls";
import type { ItemFieldsProps } from "@/features/editor/editor-list";
import type { ItemEdit } from "@/stores/resume-edits";

type EditableItem = { id: string; visible: boolean };

type TextKey<Item> = Extract<
	{
		[Key in Exclude<keyof Item, "id">]: NonNullable<Item[Key]> extends string ? Key : never;
	}[Exclude<keyof Item, "id">],
	string
>;

export type EntryField<Item extends EditableItem> = {
	key: TextKey<Item>;
	label: string;
	multiline?: boolean;
	inputMode?: "url";
	validate?: (value: string) => string | undefined;
};

export function entryFieldId(scope: string, id: string, key: string) {
	return editorId("field", scope, id, key);
}

export function EntryFields<Item extends EditableItem>({
	item,
	scope,
	edit,
	fields,
}: ItemFieldsProps<Item> & { fields: readonly EntryField<Item>[] }) {
	return (
		<FieldGroup className="@container-normal grid min-w-0 gap-3 sm:grid-cols-2">
			{fields.map(({ key, label, multiline, inputMode, validate }) => {
				const id = entryFieldId(scope, item.id, key);
				const value = item[key];
				return (
					<div className={multiline ? "min-w-0 sm:col-span-2" : "min-w-0"} key={key}>
						<EditorField
							id={id}
							label={label}
							value={typeof value === "string" ? value : ""}
							multiline={multiline}
							inputMode={inputMode}
							validate={item.visible ? validate : undefined}
							update={(next) => {
								const change = {
									type: "update",
									id: item.id,
									changes: { [key]: next },
								} as ItemEdit<Item>;
								edit(change, id);
							}}
						/>
					</div>
				);
			})}
		</FieldGroup>
	);
}
