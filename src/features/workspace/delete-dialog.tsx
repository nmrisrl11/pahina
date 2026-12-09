import { useState, type ReactNode } from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FieldError } from "@/components/ui/field";

export function DeleteDialog({
	label,
	description,
	review,
	onClose,
	onConfirm,
	restoreFocus,
}: {
	onClose: () => void;
	restoreFocus: (event: Event) => void;
	label: string;
	description: ReactNode;
	review?: ReactNode;
	onConfirm: () => Promise<void>;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();

	async function remove() {
		setBusy(true);
		setError(undefined);
		try {
			await onConfirm();
			onClose();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "The operation failed. Try again.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<AlertDialog
			open
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
		>
			<AlertDialogContent onCloseAutoFocus={restoreFocus}>
				<AlertDialogHeader>
					<AlertDialogTitle>{label}?</AlertDialogTitle>
					<AlertDialogDescription className="wrap-anywhere">{description}</AlertDialogDescription>
				</AlertDialogHeader>
				{review}
				<FieldError>{error}</FieldError>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
					<AlertDialogAction
						variant="destructive"
						disabled={busy}
						onClick={(event) => {
							event.preventDefault();
							void remove();
						}}
					>
						{busy ? "Deleting…" : label}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
