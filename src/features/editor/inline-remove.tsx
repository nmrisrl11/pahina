import { useId, useRef, useState, type RefObject } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function useInlineRemove() {
	const [open, setOpen] = useState(false);
	const trigger = useRef<HTMLButtonElement>(null);
	const cancel = useRef<HTMLButtonElement>(null);
	return {
		open,
		trigger,
		cancel,
		request: () => setOpen(true),
		onMenuClose: (event: Event) => {
			if (!cancel.current) return;
			event.preventDefault();
			cancel.current.focus();
		},
		dismiss: () => setOpen(false),
		cancelAndRestore: () => {
			trigger.current?.focus();
			setOpen(false);
		},
	};
}

export function InlineRemove({
	label,
	action,
	cancelRef,
	onCancel,
	onDismiss,
	onRemove,
}: {
	label: string;
	action: string;
	cancelRef: RefObject<HTMLButtonElement | null>;
	onCancel: () => void;
	onDismiss: () => void;
	onRemove: () => void;
}) {
	const titleId = useId();
	return (
		<Alert
			role="group"
			aria-labelledby={titleId}
			className="my-2 gap-2 border-destructive/30 bg-surface-subtle"
			onBlur={(event) => {
				if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) onDismiss();
			}}
			onKeyDown={(event) => {
				if (event.key === "Escape") {
					event.preventDefault();
					onCancel();
				}
			}}
		>
			<AlertTitle id={titleId} className="wrap-anywhere">
				Remove {label}?
			</AlertTitle>
			<div
				className="flex flex-wrap justify-end gap-2"
				onMouseDown={(event) => {
					// Safari moves focus to the sortable row before clicking a button.
					if (
						event.button === 0 &&
						event.target instanceof Element &&
						event.target.closest("button")
					) {
						event.preventDefault();
					}
				}}
			>
				<Button
					type="button"
					ref={cancelRef}
					size="sm"
					variant="outline"
					className="pointer-coarse:min-h-11"
					onClick={onCancel}
				>
					Cancel
				</Button>
				<Button
					type="button"
					size="sm"
					variant="destructive"
					className="pointer-coarse:min-h-11"
					onClick={onRemove}
				>
					{action}
				</Button>
			</div>
		</Alert>
	);
}
