import { FileTextIcon } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { readJsonBackup } from "@/lib/exporters/json-exporter";
import type { BackupParseResult } from "@/schemas/backup-schema";
import { resumeTitleLimit, resumeTitleSchema, truncateResumeTitle } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import type { WorkspaceDialog } from "@/stores/ui-store";

type MaybeError = string | undefined;
const visibleIssueLimit = 12;
const deleteTitlePreviewLimit = 56;

interface DialogProps {
	onClose: () => void;
	restoreFocus: (event: Event) => void;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : "The operation failed. Try again.";
}

function DeleteDialog({
	label,
	description,
	review,
	onClose,
	onConfirm,
	restoreFocus,
}: DialogProps & {
	label: string;
	description: ReactNode;
	review?: ReactNode;
	onConfirm: () => Promise<void>;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<MaybeError>();

	async function remove() {
		setBusy(true);
		setError(undefined);
		try {
			await onConfirm();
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

function RenameDialog({
	title,
	id,
	onClose,
	restoreFocus,
}: DialogProps & { title: string; id: string }) {
	const [name, setName] = useState(title);
	const [error, setError] = useState<MaybeError>();
	const [busy, setBusy] = useState(false);
	const input = useRef<HTMLInputElement>(null);

	async function rename(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (busy) return;
		const parsed = resumeTitleSchema.safeParse(name);
		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message);
			input.current?.focus();
			return;
		}

		setBusy(true);
		setError(undefined);
		try {
			await editorStore.getState().renameResume(id, parsed.data);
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
			<DialogContent
				showCloseButton={!busy}
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					input.current?.focus();
					input.current?.select();
				}}
				onCloseAutoFocus={restoreFocus}
			>
				<DialogHeader>
					<DialogTitle>Rename resume</DialogTitle>
					<DialogDescription>The title appears in the Library.</DialogDescription>
				</DialogHeader>
				<form
					className="grid grid-cols-1 gap-4"
					onSubmit={(event) => {
						void rename(event);
					}}
				>
					<Field data-invalid={Boolean(error)}>
						<FieldLabel htmlFor="library-resume-title">Resume title</FieldLabel>
						<Input
							id="library-resume-title"
							ref={input}
							value={name}
							dir="auto"
							readOnly={busy}
							aria-invalid={Boolean(error)}
							aria-describedby={error ? "library-resume-title-error" : "library-resume-title-limit"}
							onChange={(event) => {
								setName(event.target.value);
								setError(undefined);
							}}
						/>
						{error ? (
							<FieldError id="library-resume-title-error">{error}</FieldError>
						) : (
							<FieldDescription id="library-resume-title-limit">
								Up to {resumeTitleLimit} characters.
							</FieldDescription>
						)}
					</Field>
					<DialogFooter>
						<Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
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
	const [fileName, setFileName] = useState("");
	const fileInput = useRef<HTMLInputElement>(null);
	const replaceTrigger = useRef<HTMLButtonElement>(null);
	const fileVersion = useRef(0);

	async function readFile(file?: File) {
		const version = ++fileVersion.current;
		setError(undefined);
		setParsed(undefined);
		setReading(Boolean(file));
		setFileName(file?.name ?? "");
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
							ref={fileInput}
							type="file"
							accept=".json,application/json"
							disabled={busy}
							hidden
							className="hidden"
							aria-invalid={issues.length > 0}
							aria-describedby={issues.length ? "backup-issues" : undefined}
							onChange={(event) => {
								void readFile(event.target.files?.[0]);
							}}
						/>
						<div className="flex min-w-0 flex-wrap items-center gap-2">
							<Button
								type="button"
								variant="supporting"
								className="pointer-coarse:min-h-11"
								disabled={busy}
								aria-describedby={fileName ? "backup-file-name" : undefined}
								aria-invalid={issues.length > 0}
								onClick={() => fileInput.current?.click()}
							>
								Choose file
							</Button>
							{fileName && (
								<span
									id="backup-file-name"
									dir="auto"
									className="min-w-0 text-sm wrap-anywhere text-muted-foreground"
								>
									{fileName}
								</span>
							)}
						</div>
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
						variant="supporting"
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
	dialog,
	onClose,
	restoreFocus,
	onImported,
	onDeleted,
	onDeletedMany,
}: DialogProps & {
	dialog: WorkspaceDialog;
	onImported: (count: number) => void;
	onDeleted: (id: string) => void;
	onDeletedMany: (count: number) => void;
}) {
	const props = { onClose, restoreFocus };
	if (dialog.type === "delete") {
		const name = dialog.title.trim() || "Untitled resume";
		const shortName = truncateResumeTitle(name, deleteTitlePreviewLimit);
		return (
			<DeleteDialog
				{...props}
				label="Delete resume"
				description={
					<>
						“
						<bdi title={shortName === name ? undefined : name}>
							{shortName}
							{shortName !== name && "…"}
						</bdi>
						” will be deleted from this browser.
					</>
				}
				onConfirm={async () => {
					await editorStore.getState().deleteResume(dialog.resumeId);
					onDeleted(dialog.resumeId);
				}}
			/>
		);
	}
	if (dialog.type === "delete-many") {
		const count = dialog.resumeIds.length;
		const resumes = count === 1 ? "1 resume" : `${count.toLocaleString()} resumes`;
		const remaining = count - dialog.resumeNames.length;
		return (
			<DeleteDialog
				{...props}
				label={`Delete ${resumes}`}
				description={`${resumes} will be permanently deleted from this browser.`}
				review={
					<div className="min-w-0 border-y">
						<ul aria-label="Resumes to delete" className="divide-y">
							{dialog.resumeNames.map((title, index) => (
								<li
									key={dialog.resumeIds[index]}
									className="flex min-w-0 items-center gap-2 py-2 text-sm"
								>
									<FileTextIcon
										aria-hidden="true"
										className="size-4 shrink-0 text-muted-foreground"
									/>
									<bdi className="line-clamp-2 wrap-anywhere">{title}</bdi>
								</li>
							))}
						</ul>
						{remaining > 0 && (
							<p className="border-t py-2 text-xs text-muted-foreground">
								and {remaining.toLocaleString()} more
							</p>
						)}
					</div>
				}
				onConfirm={async () => {
					const deletedCount = await editorStore.getState().deleteResumes(dialog.resumeIds);
					onDeletedMany(deletedCount);
				}}
			/>
		);
	}
	if (dialog.type === "rename")
		return <RenameDialog {...props} title={dialog.title} id={dialog.resumeId} />;
	return <ImportDialog {...props} onImported={onImported} />;
}
