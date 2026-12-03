import { ChevronDownIcon, EllipsisIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { memo, useCallback, useState, type ComponentType, type ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { editorId, useEditorFocus, VisibilityButton } from "@/features/editor/editor-controls";
import { EditorSortableItem, EditorSortableList } from "@/features/editor/editor-sortable";
import { InlineRemove, useInlineRemove } from "@/features/editor/inline-remove";
import type { ItemEdit } from "@/stores/resume-edits";

type ListItem = { id: string; visible: boolean };
export type EditItem<Item extends ListItem> = (edit: ItemEdit<Item>, typingKey?: string) => void;
export type ItemFieldsProps<Item extends ListItem> = {
	item: Item;
	scope: string;
	edit: EditItem<Item>;
};

interface ItemRowProps<Item extends ListItem> extends ItemFieldsProps<Item> {
	label: string;
	fields: ComponentType<ItemFieldsProps<Item>>;
	collapsible: boolean;
	newItem: boolean;
	previous?: string;
	following?: string;
	moveDownBefore?: string;
	onRemove: (id: string, fallback?: string) => void;
	move: (id: string, beforeId: string | null) => void;
	order: readonly string[];
}

function ItemRow<Item extends ListItem>({
	item,
	scope,
	edit,
	label,
	fields: Fields,
	collapsible,
	newItem,
	previous,
	following,
	moveDownBefore,
	onRemove,
	move,
	order,
}: ItemRowProps<Item>) {
	const removal = useInlineRemove();
	const header = (handle: ReactNode) => (
		<div className="flex min-w-0 flex-wrap items-center gap-1">
			{handle}
			{collapsible ? (
				<CollapsibleTrigger asChild>
					<Button
						variant="ghost"
						className="group min-w-[min(100%,5rem)] flex-1 justify-start"
						data-editor-row-trigger
						title={label}
					>
						<ChevronDownIcon data-icon="inline-start" className="group-aria-expanded:rotate-180" />
						<span dir="auto" className="truncate">
							{label}
						</span>
					</Button>
				</CollapsibleTrigger>
			) : (
				<div
					dir="auto"
					className="min-w-[min(100%,5rem)] flex-1 truncate text-sm font-medium"
					title={label}
				>
					{label}
				</div>
			)}
			{!item.visible && <span className="text-xs text-muted-foreground">Hidden</span>}
			<VisibilityButton
				label={label}
				visible={item.visible}
				onToggle={() => edit({ type: "toggle", id: item.id })}
			/>
			<DropdownMenu modal={false}>
				<DropdownMenuTrigger asChild>
					<Button
						ref={removal.trigger}
						variant="ghost"
						size="icon"
						aria-label={`Actions for ${label}`}
					>
						<EllipsisIcon />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" onCloseAutoFocus={removal.onMenuClose}>
					<DropdownMenuGroup>
						<DropdownMenuItem
							disabled={!previous}
							onSelect={() => {
								if (previous) edit({ type: "move", id: item.id, beforeId: previous });
							}}
						>
							Move up
						</DropdownMenuItem>
						<DropdownMenuItem
							disabled={!following}
							onSelect={() => edit({ type: "move", id: item.id, beforeId: moveDownBefore ?? null })}
						>
							Move down
						</DropdownMenuItem>
					</DropdownMenuGroup>
					<DropdownMenuSeparator />
					<DropdownMenuGroup>
						<DropdownMenuItem variant="destructive" onSelect={removal.request}>
							<Trash2Icon />
							Remove
						</DropdownMenuItem>
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
	const confirmation = removal.open && (
		<InlineRemove
			label={label}
			action="Remove"
			cancelRef={removal.cancel}
			onCancel={removal.cancelAndRestore}
			onDismiss={removal.dismiss}
			onRemove={() => onRemove(item.id, following ?? previous)}
		/>
	);
	const fields = (
		<div className="min-w-0 pt-2">
			<Fields item={item} scope={scope} edit={edit} />
		</div>
	);
	return (
		<EditorSortableItem
			as="li"
			scope={scope}
			itemId={item.id}
			items={order}
			label={label}
			move={move}
			className="min-w-0 rounded-lg border bg-surface p-2.5"
			id={editorId("row", scope, item.id)}
		>
			{(handle) =>
				collapsible ? (
					<Collapsible defaultOpen={newItem}>
						{header(handle)}
						{confirmation}
						<CollapsibleContent>{fields}</CollapsibleContent>
					</Collapsible>
				) : (
					<>
						{header(handle)}
						{confirmation}
						{fields}
					</>
				)
			}
		</EditorSortableItem>
	);
}
const MemoItemRow = memo(ItemRow) as typeof ItemRow;

export function EditorList<Item extends ListItem>({
	items,
	scope,
	noun,
	labelFor,
	fields,
	edit,
	create,
	collapsible = false,
}: {
	items: readonly Item[];
	scope: string;
	noun: string;
	labelFor?: (item: Item) => string;
	fields: ComponentType<ItemFieldsProps<Item>>;
	edit: EditItem<Item>;
	create: () => Item;
	collapsible?: boolean;
}) {
	const focus = useEditorFocus();
	const [newId, setNewId] = useState<string>();
	const addId = editorId("add", scope);
	const order = useShallow((list: readonly Item[]) => list.map(({ id }) => id))(items);
	const move = useCallback(
		(id: string, beforeId: string | null) => edit({ type: "move", id, beforeId }),
		[edit],
	);
	const remove = useCallback(
		(id: string, fallback?: string) => {
			edit({ type: "remove", id });
			focus(fallback ? editorId("row", scope, fallback) : editorId("add", scope), true);
		},
		[edit, focus, scope],
	);

	return (
		<div className="flex min-w-0 flex-col items-start gap-2">
			{items.length > 0 && (
				<ul className="flex w-full min-w-0 flex-col gap-2" aria-label={`${noun} items`}>
					<EditorSortableList scope={scope} items={order}>
						{items.map((item, index) => (
							<MemoItemRow
								key={item.id}
								item={item}
								scope={scope}
								label={labelFor?.(item).trim() || `${noun} ${index + 1}`}
								fields={fields}
								edit={edit}
								collapsible={collapsible}
								newItem={item.id === newId}
								previous={items[index - 1]?.id}
								following={items[index + 1]?.id}
								moveDownBefore={items[index + 2]?.id}
								onRemove={remove}
								order={order}
								move={move}
							/>
						))}
					</EditorSortableList>
				</ul>
			)}
			<Button
				variant="outline"
				size="sm"
				id={addId}
				onClick={() => {
					const item = create();
					setNewId(item.id);
					edit({ type: "add", item });
					focus(editorId("row", scope, item.id), true);
				}}
			>
				<PlusIcon data-icon="inline-start" />
				Add {noun.toLowerCase()}
			</Button>
		</div>
	);
}
