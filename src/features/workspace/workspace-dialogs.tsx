import { CheckIcon, CircleAlertIcon, FileJsonIcon, FileTextIcon } from "lucide-react";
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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { readJsonBackup } from "@/lib/exporters/json-exporter";
import type { BackupParseResult } from "@/schemas/backup-schema";
import { resumeTitleLimit, resumeTitleSchema, truncateResumeTitle } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import type { WorkspaceDialog } from "@/stores/ui-store";

type MaybeError = string | undefined;
const visibleIssueLimit = 6;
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
	const backupError = issues.length === 1 && issues[0].path === "" ? issues[0].message : null;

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
				className="gap-5 sm:max-w-md"
			>
				<DialogHeader className="pr-8">
					<DialogTitle className="text-lg">Import JSON</DialogTitle>
					<DialogDescription>
						Open a Pahina backup to bring its resumes into this browser.
					</DialogDescription>
				</DialogHeader>
				<div className="grid min-w-0 gap-3">
					<div className="min-w-0 rounded-lg border bg-muted/50 p-3">
						<Input
							ref={fileInput}
							type="file"
							accept=".json,application/json"
							disabled={busy}
							hidden
							className="hidden"
							onChange={(event) => {
								const file = event.target.files?.[0];
								if (file) void readFile(file);
								event.target.value = "";
							}}
						/>
						<div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
							<div className="flex min-w-0 flex-[1_1_11rem] items-center gap-3">
								<span className="flex size-9 shrink-0 items-center justify-center rounded-md border bg-background">
									<FileJsonIcon aria-hidden="true" className="size-4 text-muted-foreground" />
								</span>
								<div className="min-w-0">
									<p dir="auto" title={fileName || undefined} className="truncate font-medium">
										{fileName || "Pahina backup"}
									</p>
									<p id="import-backup-hint" className="text-xs text-muted-foreground">
										JSON file exported from Pahina
									</p>
								</div>
							</div>
							<Button
								type="button"
								variant={fileName ? "outline" : "default"}
								className="pointer-coarse:min-h-11"
								disabled={busy}
								aria-describedby={
									issues.length ? "import-backup-hint backup-issues" : "import-backup-hint"
								}
								onClick={() => fileInput.current?.click()}
							>
								{fileName ? "Choose another file" : "Choose backup file"}
							</Button>
						</div>
						<div role="status" className="text-sm">
							{reading && <p className="mt-3 text-muted-foreground">Reading backup…</p>}
							{valid && (
								<p className="mt-3 flex items-center gap-2 border-t pt-3 font-medium">
									<CheckIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
									{count === 0
										? "This backup contains no resumes."
										: `${count} ${count === 1 ? "resume" : "resumes"} ready to import.`}
								</p>
							)}
						</div>
					</div>
					{issues.length > 0 && (
						<div className="flex min-w-0 items-start gap-2.5 rounded-lg border bg-background p-3">
							<CircleAlertIcon
								aria-hidden="true"
								className="mt-0.5 size-4 shrink-0 text-destructive"
							/>
							<div className="grid min-w-0 gap-2">
								<div id="backup-issues" role="alert">
									<p className="font-medium">Couldn’t open this backup</p>
									<p className="mt-0.5 text-muted-foreground">
										{backupError && `${backupError} `}Choose a JSON backup exported from Pahina.
									</p>
								</div>
								{!backupError && (
									<details className="min-w-0 text-xs text-muted-foreground">
										<summary className="w-fit cursor-pointer py-1 font-medium focus-visible:outline-2 focus-visible:outline-ring">
											Technical details
										</summary>
										<ul className="mt-1 list-disc space-y-1 ps-4 wrap-anywhere">
											{issues.slice(0, visibleIssueLimit).map(({ path, message }, index) => (
												<li key={`${path}-${index}`}>{path ? `${path} · ${message}` : message}</li>
											))}
										</ul>
										{remainingIssues > 0 && (
											<p className="mt-2">
												{remainingIssues} more {remainingIssues === 1 ? "issue" : "issues"} in this
												file.
											</p>
										)}
									</details>
								)}
							</div>
						</div>
					)}
					{count > 0 && (
						<p className="text-sm text-muted-foreground">
							Merge adds these resumes and keeps your current Library.
						</p>
					)}
					<FieldError>{error}</FieldError>
				</div>
				{valid && (
					<DialogFooter className="sm:flex-wrap">
						<Button
							variant="ghost"
							className="h-auto min-h-8 whitespace-normal pointer-coarse:min-h-11"
							ref={replaceTrigger}
							disabled={busy}
							onClick={() => setReplace(true)}
						>
							Replace workspace…
						</Button>
						<Button
							className="h-auto min-h-8 whitespace-normal pointer-coarse:min-h-11"
							disabled={count === 0 || busy}
							onClick={() => {
								void applyImport("merge");
							}}
						>
							{busy ? "Importing…" : "Merge resumes"}
						</Button>
					</DialogFooter>
				)}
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
