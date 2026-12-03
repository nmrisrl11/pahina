import { useRef, useState } from "react";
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

type DialogKind = "delete" | "import";
type MaybeError = string | undefined;
const visibleIssueLimit = 12;

interface DialogProps {
	onClose: () => void;
	restoreFocus: (event: Event) => void;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : "The operation failed. Try again.";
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
	const remainingIssues = Math.max(0, issues.length - visibleIssueLimit);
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
						{issues.length > 0 && (
							<div id="backup-issues" className="wrap-anywhere">
								<FieldError
									errors={issues.slice(0, visibleIssueLimit).map(({ path, message }) => ({
										message: path ? `${path} · ${message}` : message,
									}))}
								/>
								{remainingIssues > 0 && (
									<p className="mt-1 text-sm text-muted-foreground">
										{remainingIssues} more {remainingIssues === 1 ? "issue" : "issues"} in this
										file.
									</p>
								)}
							</div>
						)}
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
	if (kind === "delete" && id) return <DeleteDialog {...props} title={title} id={id} />;
	if (kind === "import") return <ImportDialog {...props} onImported={onImported} />;
}
