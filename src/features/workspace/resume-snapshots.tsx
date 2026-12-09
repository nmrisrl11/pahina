import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeftIcon, HistoryIcon } from "lucide-react";
import { type FormEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { resumeSnapshotRepository } from "@/db/repositories/resume-snapshot-repository";
import { SnapshotPreview } from "@/features/preview/preview-pane";
import { DeleteDialog } from "@/features/workspace/delete-dialog";
import { SnapshotComparison } from "@/features/workspace/snapshot-comparison";
import type { WorkspaceContext } from "@/features/workspace/workspace-navigation";
import { cn } from "@/lib/utils";
import {
	snapshotNameLimit,
	snapshotNameMinimum,
	snapshotNameSchema,
	type ResumeSnapshot,
} from "@/schemas/resume-snapshot-schema";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const snapshotDate = new Intl.DateTimeFormat(undefined, {
	dateStyle: "medium",
	timeStyle: "short",
});

type SnapshotHistoryProps = Pick<WorkspaceContext, "showNotice"> & { resumeId: string };

export function ResumeSnapshots({ resumeId, showNotice }: SnapshotHistoryProps) {
	const open = useStore(uiStore, (state) => state.overlay?.type === "snapshots");
	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next && uiStore.getState().overlay?.type === "snapshots") {
					uiStore.getState().setOverlay(null);
				}
			}}
		>
			{open && <SnapshotHistory resumeId={resumeId} showNotice={showNotice} />}
		</Dialog>
	);
}

function SnapshotHistory({ resumeId, showNotice }: SnapshotHistoryProps) {
	const snapshots = useLiveQuery(
		() => resumeSnapshotRepository.list(resumeId).catch(() => null),
		[resumeId],
	);
	const [name, setName] = useState("");
	const [selectedId, setSelectedId] = useState<string>();
	const [view, setView] = useState<"history" | "preview" | "compare">("history");
	const [pending, setPending] = useState<"save" | "restore">();
	const [nameError, setNameError] = useState<string>();
	const [operationError, setOperationError] = useState<string>();
	const [status, setStatus] = useState("");
	const [deleteTarget, setDeleteTarget] = useState<Pick<ResumeSnapshot, "id" | "name">>();
	const inputId = useId();
	const hintId = useId();
	const errorId = useId();
	const titleRef = useRef<HTMLHeadingElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const selectedButton = useRef<HTMLButtonElement>(null);
	const deleteButton = useRef<HTMLButtonElement>(null);
	const compareButton = useRef<HTMLButtonElement>(null);
	const focusOnRender = useRef<"title" | "row" | "compare-button" | null>(null);
	const snapshot = view !== "history" ? snapshots?.find(({ id }) => id === selectedId) : undefined;
	const previewId = snapshot?.id;

	useLayoutEffect(() => {
		const target = focusOnRender.current;
		focusOnRender.current = null;
		if (target === "title") titleRef.current?.focus();
		if (target === "row") (selectedButton.current ?? titleRef.current)?.focus();
		if (target === "compare-button") compareButton.current?.focus();
	}, [previewId, view]);

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending) return;
		setOperationError(undefined);
		setStatus("");
		const parsed = snapshotNameSchema.safeParse(name);
		if (!parsed.success) {
			setNameError(parsed.error.issues[0]?.message);
			inputRef.current?.focus();
			return;
		}
		setPending("save");
		try {
			await editorStore.getState().saveSnapshot(resumeId, parsed.data);
			setName("");
			setStatus("Snapshot saved");
			inputRef.current?.focus();
		} catch (error) {
			setOperationError(error instanceof Error ? error.message : "Could not save the snapshot.");
		} finally {
			setPending(undefined);
		}
	}

	async function restore() {
		if (!snapshot || pending) return;
		setOperationError(undefined);
		setPending("restore");
		try {
			await resumeSnapshotRepository.restoreAsCopy(resumeId, snapshot.id);
			uiStore.getState().setOverlay(null);
			showNotice({ message: "Snapshot restored as a new Library copy" });
		} catch (error) {
			setOperationError(error instanceof Error ? error.message : "Could not restore the snapshot.");
			setPending(undefined);
		}
	}

	return (
		<DialogContent
			className={cn(
				"sm:max-w-lg",
				snapshot && "flex h-[min(54rem,calc(100dvh-2rem))] flex-col sm:max-w-4xl",
				snapshot && view === "compare" && "h-[calc(100dvh-2rem)] lg:max-w-7xl",
			)}
			showCloseButton={!pending}
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				titleRef.current?.focus();
			}}
			onCloseAutoFocus={(event) => {
				event.preventDefault();
				document.getElementById("resume-switcher")?.focus();
			}}
			onEscapeKeyDown={(event) => {
				if (pending) event.preventDefault();
			}}
			onInteractOutside={(event) => {
				if (pending) event.preventDefault();
			}}
		>
			{snapshot && view === "compare" ? (
				<>
					<DialogHeader className="pe-8">
						<Button
							variant="ghost"
							size="sm"
							className="-ms-2 self-start"
							onClick={() => {
								focusOnRender.current = "compare-button";
								setView("preview");
							}}
						>
							<ArrowLeftIcon data-icon="inline-start" />
							Back to snapshot
						</Button>
						<DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">
							Compare with current resume
						</DialogTitle>
						<DialogDescription className="wrap-anywhere">
							Changes from “<bdi>{snapshot.name}</bdi>” to your current draft.
						</DialogDescription>
					</DialogHeader>
					<SnapshotComparison previous={snapshot.resume} />
				</>
			) : snapshot ? (
				<>
					<DialogHeader className="pe-8">
						<Button
							variant="ghost"
							size="sm"
							className="-ms-2 self-start"
							disabled={Boolean(pending)}
							onClick={() => {
								focusOnRender.current = "row";
								setView("history");
								setOperationError(undefined);
							}}
						>
							<ArrowLeftIcon data-icon="inline-start" />
							All snapshots
						</Button>
						<DialogTitle
							ref={titleRef}
							tabIndex={-1}
							dir="auto"
							className="wrap-anywhere outline-none"
						>
							{snapshot.name}
						</DialogTitle>
						<DialogDescription>
							Saved {snapshotDate.format(snapshot.createdAt)}. Restoring creates an independent
							resume in your Library.
						</DialogDescription>
					</DialogHeader>
					<div className="flex min-h-0 flex-1 overflow-hidden rounded-md border bg-surface-subtle">
						<SnapshotPreview key={snapshot.id} resume={snapshot.resume} />
					</div>
					<FieldError>{operationError}</FieldError>
					<div
						role="group"
						aria-label="Snapshot actions"
						className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 border-t pt-3 max-[360px]:gap-1 sm:gap-2 motion-safe:[&_button]:transition-[color,background-color,border-color,scale] max-[360px]:[&_button]:px-1 motion-safe:[&_button:active]:scale-[0.97]"
					>
						<Button
							ref={deleteButton}
							variant="ghost"
							aria-label="Delete snapshot"
							className="text-destructive pointer-coarse:min-h-11"
							disabled={Boolean(pending)}
							onClick={() => setDeleteTarget({ id: snapshot.id, name: snapshot.name })}
						>
							Delete
						</Button>
						<Button
							ref={compareButton}
							variant="ghost"
							aria-label="Compare with current resume"
							className="pointer-coarse:min-h-11"
							disabled={Boolean(pending)}
							onClick={() => {
								focusOnRender.current = "title";
								setView("compare");
							}}
						>
							Compare
						</Button>
						<Button
							className="pointer-coarse:min-h-11"
							disabled={Boolean(pending)}
							onClick={() => void restore()}
						>
							{pending === "restore" ? "Restoring…" : "Restore as copy"}
						</Button>
					</div>
				</>
			) : (
				<>
					<DialogHeader className="pe-8">
						<DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">
							Resume snapshots
						</DialogTitle>
						<DialogDescription>
							Save a named version of this resume to revisit later.
						</DialogDescription>
					</DialogHeader>
					<form className="grid gap-2" noValidate onSubmit={(event) => void save(event)}>
						<FieldGroup>
							<Field data-invalid={Boolean(nameError)}>
								<div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
									<FieldLabel htmlFor={inputId}>Snapshot name</FieldLabel>
									<span id={hintId} className="text-xs text-muted-foreground">
										{snapshotNameMinimum}–{snapshotNameLimit} characters
									</span>
								</div>
								<div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
									<Input
										ref={inputRef}
										id={inputId}
										value={name}
										required
										readOnly={Boolean(pending)}
										aria-invalid={Boolean(nameError)}
										aria-describedby={nameError ? `${hintId} ${errorId}` : hintId}
										className="text-base sm:text-sm pointer-coarse:h-11"
										onChange={(event) => {
											setName(event.target.value);
											setNameError(undefined);
											setStatus("");
										}}
									/>
									<Button
										className="pointer-coarse:min-h-11"
										type="submit"
										disabled={Boolean(pending)}
									>
										{pending === "save" ? "Saving…" : "Save snapshot"}
									</Button>
								</div>
								<FieldError id={errorId}>{nameError}</FieldError>
							</Field>
						</FieldGroup>
						<FieldError>{operationError}</FieldError>
						<span role="status" className="text-xs text-muted-foreground empty:sr-only">
							{status}
						</span>
					</form>
					{snapshots === undefined ? (
						<p role="status" className="text-muted-foreground">
							Loading snapshots…
						</p>
					) : snapshots === null ? (
						<FieldError>Could not load snapshots. Reopen this dialog to try again.</FieldError>
					) : snapshots.length === 0 ? (
						<Empty className="rounded-md border bg-surface-subtle p-4 sm:p-5">
							<EmptyHeader>
								<EmptyMedia variant="icon">
									<HistoryIcon />
								</EmptyMedia>
								<EmptyDescription>No snapshots yet.</EmptyDescription>
							</EmptyHeader>
						</Empty>
					) : (
						<ul aria-label="Saved snapshots" className="divide-y rounded-md border">
							{snapshots.map(({ id, name: savedName, createdAt }) => (
								<li key={id} className="p-1">
									<Button
										ref={id === selectedId ? selectedButton : undefined}
										variant="ghost"
										className="h-auto min-h-11 w-full justify-between gap-2 text-start whitespace-normal"
										disabled={Boolean(pending)}
										onClick={() => {
											focusOnRender.current = "title";
											setSelectedId(id);
											setView("preview");
											setOperationError(undefined);
										}}
									>
										<span className="min-w-0 wrap-anywhere" dir="auto">
											{savedName}
										</span>
										<time
											dateTime={new Date(createdAt).toISOString()}
											className="text-end text-xs text-muted-foreground"
										>
											{snapshotDate.format(createdAt)}
										</time>
									</Button>
								</li>
							))}
						</ul>
					)}
				</>
			)}
			{deleteTarget && (
				<DeleteDialog
					label="Delete snapshot"
					description={
						<>
							“<bdi>{deleteTarget.name}</bdi>” will be permanently removed from snapshot history.
						</>
					}
					onClose={() => setDeleteTarget(undefined)}
					onConfirm={async () => {
						await resumeSnapshotRepository.remove(resumeId, deleteTarget.id);
						setView("history");
						setSelectedId(undefined);
						setOperationError(undefined);
						setStatus("Snapshot deleted");
					}}
					restoreFocus={(event) => {
						event.preventDefault();
						(deleteButton.current ?? titleRef.current)?.focus();
					}}
				/>
			)}
		</DialogContent>
	);
}
