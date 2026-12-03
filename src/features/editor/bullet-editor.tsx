import { FieldGroup } from "@/components/ui/field";
import { editorId, EditorField } from "@/features/editor/editor-controls";
import { EditorList, type EditItem, type ItemFieldsProps } from "@/features/editor/editor-list";
import { entryFieldId } from "@/features/editor/entry-fields";
import type { BulletItem } from "@/schemas/resume-schema";

export function bulletListScope(scope: string, id: string) {
	return editorId("list", scope, id, "bullets");
}

function BulletFields({ item, scope, edit }: ItemFieldsProps<BulletItem>) {
	const id = entryFieldId(scope, item.id, "text");
	return (
		<FieldGroup>
			<EditorField
				id={id}
				label="Bullet text"
				value={item.text}
				multiline
				update={(text) => edit({ type: "update", id: item.id, changes: { text } }, id)}
			/>
		</FieldGroup>
	);
}

const createBullet = (): BulletItem => ({ id: crypto.randomUUID(), text: "", visible: true });

export function BulletEditor({
	items,
	scope,
	edit,
}: {
	items: BulletItem[];
	scope: string;
	edit: EditItem<BulletItem>;
}) {
	return (
		<div className="flex min-w-0 flex-col gap-2">
			<p className="text-xs text-muted-foreground">
				Use <code>**bold**</code> to emphasize text in a bullet.
			</p>
			<EditorList
				items={items}
				scope={scope}
				noun="Bullet"
				fields={BulletFields}
				edit={edit}
				create={createBullet}
			/>
		</div>
	);
}
