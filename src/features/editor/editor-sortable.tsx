import {
	closestCenter,
	DndContext,
	KeyboardSensor,
	PointerSensor,
	pointerWithin,
	useSensor,
	useSensors,
	type CollisionDetection,
	type DragEndEvent,
	type KeyboardCoordinateGetter,
	type Modifier,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { editorId } from "@/features/editor/editor-controls";
import { cn } from "@/lib/utils";

type MoveItem = (id: string, beforeId: string | null) => void;
type EditorDragData = {
	scope: string;
	id: string;
	items: readonly string[];
	label: string;
	move: MoveItem;
};

function dragData(source?: { data: { current?: Record<string, unknown> } } | null) {
	return source?.data.current?.editor as EditorDragData | undefined;
}

function sortableId(scope: string, id: string) {
	return editorId("drag", scope, id);
}

export function getDropPosition(items: readonly string[], id: string, overId: string) {
	const from = items.indexOf(id);
	const to = items.indexOf(overId);
	if (from < 0 || to < 0 || from === to) return undefined;
	return { index: to, beforeId: from > to ? items[to] : (items[to + 1] ?? null) };
}

const collideInList: CollisionDetection = (args) => {
	const scope = dragData(args.active)?.scope;
	if (!scope) return [];

	const droppableContainers = args.droppableContainers.filter(
		(container) => dragData(container)?.scope === scope,
	);
	const collision = { ...args, droppableContainers };
	if (!args.pointerCoordinates) return closestCenter(collision);

	// Follow the finger vertically while keeping the hit test in the dragged row's column.
	return pointerWithin({
		...collision,
		pointerCoordinates: {
			x: args.collisionRect.left + args.collisionRect.width / 2,
			y: args.pointerCoordinates.y,
		},
	});
};

const moveWithKeyboard: KeyboardCoordinateGetter = (event, { context }) => {
	if (event.code !== "ArrowUp" && event.code !== "ArrowDown") return;
	event.preventDefault();
	const active = dragData(context.active);
	if (!active || !context.collisionRect) return;

	const current = dragData(context.over)?.id ?? active.id;
	const index = active.items.indexOf(current);
	const target = active.items[index + (event.code === "ArrowUp" ? -1 : 1)];
	if (!target) return;

	const rect = context.droppableRects.get(sortableId(active.scope, target));
	if (rect) return { x: rect.left, y: rect.top + (rect.height - context.collisionRect.height) / 2 };
};

function endDrag({ active, over }: DragEndEvent) {
	const item = dragData(active);
	const target = dragData(over);
	if (!item || !target || item.scope !== target.scope) return;

	const position = getDropPosition(item.items, item.id, target.id);
	if (position) item.move(item.id, position.beforeId);
}

function positionAnnouncement(
	active: Parameters<typeof endDrag>[0]["active"],
	over: Parameters<typeof endDrag>[0]["over"],
) {
	const item = dragData(active);
	const target = dragData(over);
	if (!item || !target || item.scope !== target.scope) return;
	const index = item.items.indexOf(target.id);
	if (index >= 0) return `Position ${index + 1} of ${item.items.length}.`;
}

const accessibility = {
	screenReaderInstructions: {
		draggable:
			"Press Space to pick up an item. Use Up and Down to move it, Space to drop it, or Escape to cancel.",
	},
	announcements: {
		onDragStart({ active }: Pick<DragEndEvent, "active">) {
			return `Picked up ${dragData(active)?.label ?? "item"}.`;
		},
		onDragOver({ active, over }: Pick<DragEndEvent, "active" | "over">) {
			return positionAnnouncement(active, over);
		},
		onDragEnd({ active, over }: Pick<DragEndEvent, "active" | "over">) {
			const position = positionAnnouncement(active, over);
			return position
				? `Dropped ${dragData(active)?.label ?? "item"}. ${position}`
				: "Returned item to its original position.";
		},
		onDragCancel: () => "Reordering cancelled.",
	},
};

const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 });
const modifiers = [restrictToVerticalAxis];
const autoScroll = { threshold: { x: 0.02, y: 0.08 } };
const pointerOptions = { activationConstraint: { distance: { y: 6 } } };
const keyboardOptions = { coordinateGetter: moveWithKeyboard, scrollBehavior: "auto" } as const;

export function EditorDragContext({ children }: { children: ReactNode }) {
	const sensorAttached = useRef(false);
	const sensors = useSensors(
		useSensor(PointerSensor, pointerOptions),
		useSensor(KeyboardSensor, keyboardOptions),
	);
	useEffect(
		() => () => {
			if (sensorAttached.current) {
				// Let the active sensor run its own Escape cleanup before the editor is discarded.
				document.dispatchEvent(
					new KeyboardEvent("keydown", { code: "Escape", key: "Escape", cancelable: true }),
				);
			}
		},
		[],
	);
	const idle = () => {
		sensorAttached.current = false;
	};

	return (
		<DndContext
			sensors={sensors}
			modifiers={modifiers}
			autoScroll={autoScroll}
			collisionDetection={collideInList}
			accessibility={accessibility}
			onDragPending={() => {
				sensorAttached.current = true;
			}}
			onDragStart={() => {
				sensorAttached.current = true;
			}}
			onDragCancel={idle}
			onDragAbort={idle}
			onDragEnd={(event) => {
				idle();
				endDrag(event);
			}}
		>
			{children}
		</DndContext>
	);
}

export function EditorSortableList({
	scope,
	items,
	children,
}: {
	scope: string;
	items: readonly string[];
	children: ReactNode;
}) {
	const sortableIds = useMemo(() => items.map((id) => sortableId(scope, id)), [scope, items]);
	return (
		<SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
			{children}
		</SortableContext>
	);
}

export function EditorSortableItem({
	as: Wrapper,
	scope,
	itemId,
	items,
	label,
	move,
	className,
	id,
	children,
}: {
	as: "li" | "div";
	scope: string;
	itemId: string;
	items: readonly string[];
	label: string;
	move: MoveItem;
	className?: string;
	id?: string;
	children: (handle: ReactNode) => ReactNode;
}) {
	const canDrag = items.length > 1;
	const data: EditorDragData = { scope, id: itemId, items, label, move };
	const {
		attributes,
		listeners,
		setNodeRef,
		setActivatorNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({
		id: sortableId(scope, itemId),
		disabled: !canDrag,
		data: { editor: data },
		transition: { duration: 160, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
	});
	const handle = canDrag ? (
		<Button
			{...attributes}
			{...listeners}
			ref={setActivatorNodeRef}
			type="button"
			variant="ghost"
			size="icon"
			className="size-11 cursor-grab select-none active:cursor-grabbing pointer-fine:size-8"
			data-editor-drag
			aria-label={`Reorder ${label}`}
		>
			<GripVerticalIcon />
		</Button>
	) : null;

	return (
		<Wrapper
			ref={setNodeRef}
			id={id}
			tabIndex={id ? -1 : undefined}
			className={cn(
				"min-w-0",
				isDragging && "relative z-10 bg-surface ring-1 ring-border",
				className,
			)}
			data-editor-sortable
			style={{
				transform: CSS.Translate.toString(transform),
				transition: isDragging ? undefined : transition,
			}}
		>
			{children(handle)}
		</Wrapper>
	);
}
