import { useRef, useState, type FormEvent } from "react";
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
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { readJsonBackup } from "@/lib/exporters/json-exporter";
import type { BackupParseResult } from "@/schemas/backup-schema";
import { editorStore } from "@/stores/editor-store";

type DialogKind = "rename" | "delete" | "import";
type MaybeError = string | undefined;

interface DialogProps {
	onClose: () => void;
	restoreFocus: (event: Event) => void;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : "The operation failed. Try again.";
}

function RenameDialog({ title, onClose, restoreFocus }: DialogProps & { title: string }) {
	const [value, setValue] = useState(title);
	const [error, setError] = useState<MaybeError>();
	const [busy, setBusy] = useState(false);

	async function rename(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const next = value.trim();
		if (!next) {
			setError("Enter a resume title.");
			return;
		}

		setBusy(true);
		try {
			const editor = editorStore.getState();
			editor.rename(next);
			await editor.flush();
			onClose();
		} catch (cause) {
			setError(errorMessage(cause));
		} finally {
			setBusy(false);
		}
	}

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
		>
			<DialogContent onCloseAutoFocus={restoreFocus} showCloseButton={!busy}>
				<DialogHeader>
					<DialogTitle>Rename resume</DialogTitle>
					<DialogDescription>Update the title shown in the resume switcher.</DialogDescription>
				</DialogHeader>
				<form
					onSubmit={(event) => {
						void rename(event);
					}}
					className="flex flex-col gap-4"
				>
					<FieldGroup>
						<Field data-invalid={Boolean(error)}>
							<FieldLabel htmlFor="resume-title">Resume title</FieldLabel>
							<Input
								id="resume-title"
								value={value}
								readOnly={busy}
								aria-invalid={Boolean(error)}
								aria-describedby={error ? "resume-title-error" : undefined}
								onChange={(event) => {
									setValue(event.target.value);
									setError(undefined);
								}}
							/>
							<FieldError id="resume-title-error">{error}</FieldError>
						</Field>
					</FieldGroup>
					<DialogFooter>
						<Button type="button" variant="outline" disabled={busy} onClick={onClose}>
							Cancel
						</Button>
						<Button type="submit" disabled={busy}>
							{busy ? "Saving…" : "Save title"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

function DeleteDialog({
	title,
	id,
	onClose,
	restoreFocus,
}: DialogProps & { title: string; id: string }) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<MaybeError>();

	async function remove() {
		setBusy(true);
		try {
			await editorStore.getState().deleteResume(id);
			onClose();
		} catch (cause) {
			setError(errorMessage(cause));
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
					<AlertDialogTitle>Delete resume?</AlertDialogTitle>
					<AlertDialogDescription className="wrap-anywhere">
						“{title}” will be removed from this browser.
					</AlertDialogDescription>
				</AlertDialogHeader>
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
						{busy ? "Deleting…" : "Delete resume"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

function ImportDialog({
	onClose,
	restoreFocus,
	onImported,
}: DialogProps & { onImported: (count: number) => void }) {
	const [parsed, setParsed] = useState<BackupParseResult>();
	const [reading, setReading] = useState(false);
	const [busy, setBusy] = useState(false);
	const [replace, setReplace] = useState(false);
	const [error, setError] = useState<MaybeError>();
	const replaceTrigger = useRef<HTMLButtonElement>(null);
	const fileVersion = useRef(0);

	async function readFile(file?: File) {
		const version = ++fileVersion.current;
		setError(undefined);
		setParsed(undefined);
		setReading(Boolean(file));
		if (!file) return;

		const result = await readJsonBackup(file);
		if (version === fileVersion.current) {
			setParsed(result);
			setReading(false);
		}
	}

	async function applyImport(mode: "merge" | "replace") {
		if (!parsed?.success) return;

		setError(undefined);
		setBusy(true);
		try {
			const resumes = await editorStore.getState().importResumes(parsed.data, mode);
			onImported(resumes.length);
			onClose();
		} catch (cause) {
			setError(errorMessage(cause));
			setReplace(false);
		} finally {
			setBusy(false);
		}
	}

	const issues = parsed && !parsed.success ? parsed.issues : [];
	const valid = parsed?.success === true;
	const count = valid ? parsed.data.length : 0;

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
		>
			<DialogContent
				onCloseAutoFocus={restoreFocus}
				showCloseButton={!busy}
				className="sm:max-w-md"
			>
				<DialogHeader>
					<DialogTitle>Import JSON</DialogTitle>
					<DialogDescription>
						Choose a Pahina backup. Merge adds its resumes to this browser.
					</DialogDescription>
				</DialogHeader>
				<FieldGroup>
					<Field data-invalid={issues.length > 0}>
						<FieldLabel htmlFor="import-backup">Backup file</FieldLabel>
						<Input
							id="import-backup"
							type="file"
							accept=".json,application/json"
							disabled={busy}
							aria-invalid={issues.length > 0}
							aria-describedby={issues.length ? "backup-issues" : undefined}
							onChange={(event) => {
								void readFile(event.target.files?.[0]);
							}}
						/>
						<FieldError
							id="backup-issues"
							className="max-h-36 overflow-y-auto wrap-anywhere"
							errors={issues.map(({ path, message }) => ({
								message: path ? `${path} · ${message}` : message,
							}))}
						/>
					</Field>
				</FieldGroup>
				<span role="status" className="text-sm text-muted-foreground">
					{reading
						? "Reading backup…"
						: valid
							? `${count} ${count === 1 ? "resume" : "resumes"} ready to import.`
							: ""}
				</span>
				<FieldError>{error}</FieldError>
				<DialogFooter>
					<Button
						variant="outline"
						ref={replaceTrigger}
						disabled={!valid || busy}
						onClick={() => setReplace(true)}
					>
						Replace workspace…
					</Button>
					<Button
						disabled={!valid || count === 0 || busy}
						onClick={() => {
							void applyImport("merge");
						}}
					>
						{busy ? "Importing…" : "Merge resumes"}
					</Button>
				</DialogFooter>
				<AlertDialog
					open={replace}
					onOpenChange={(open) => {
						if (!busy) setReplace(open);
					}}
				>
					<AlertDialogContent
						onCloseAutoFocus={(event) => {
							event.preventDefault();
							if (replaceTrigger.current?.isConnected) replaceTrigger.current.focus();
						}}
					>
						<AlertDialogHeader>
							<AlertDialogTitle>Replace all local resumes?</AlertDialogTitle>
							<AlertDialogDescription>
								The backup will replace the resumes currently stored in this browser.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
							<AlertDialogAction
								variant="destructive"
								disabled={busy}
								onClick={(event) => {
									event.preventDefault();
									void applyImport("replace");
								}}
							>
								{busy ? "Replacing…" : "Replace all resumes"}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			</DialogContent>
		</Dialog>
	);
}

export default function WorkspaceDialogs({
	kind,
	id,
	title,
	onClose,
	restoreFocus,
	onImported,
}: DialogProps & {
	kind: DialogKind;
	id?: string;
	title: string;
	onImported: (count: number) => void;
}) {
	const props = { onClose, restoreFocus };
	if (kind === "rename") return <RenameDialog {...props} title={title} />;
	if (kind === "delete" && id) return <DeleteDialog {...props} title={title} id={id} />;
	if (kind === "import") return <ImportDialog {...props} onImported={onImported} />;
}
