import { CircleAlertIcon, FilePlus2Icon, InfoIcon, UploadIcon, XIcon } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { TooltipProvider } from "@/components/ui/tooltip";
import { settingsRepository } from "@/db/repositories/settings-repository";
import { useEditorFocus } from "@/features/editor/editor-controls";
import { exportActiveResume, printActiveResume } from "@/features/workspace/workspace-commands";
import { WorkspacePanes } from "@/features/workspace/workspace-panes";
import { WorkspaceToolbar } from "@/features/workspace/workspace-toolbar";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useTheme } from "@/hooks/use-theme";
import { ResumeSaveConflictError } from "@/db/repositories/resume-repository";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const WorkspaceDialogs = lazy(() => import("@/features/workspace/workspace-dialogs"));
let bootPromise: Promise<void> | undefined;

function startWorkspace() {
	bootPromise ??= settingsRepository
		.open()
		.then(() =>
			Promise.all([editorStore.getState().initialize(), uiStore.getState().loadPreferences()]),
		)
		.then(() => undefined)
		.catch((error: unknown) => {
			bootPromise = undefined;
			throw error;
		});
	return bootPromise;
}

function SampleBanner({ onError }: { onError: (error: unknown) => void }) {
	const isSample = useStore(editorStore, (state) => state.metadata?.isSample);
	const dismissed = useStore(uiStore, (state) => state.hasDismissedSampleBanner);
	if (!isSample || dismissed) return null;

	return (
		<Alert
			className="flex items-start gap-2.5 rounded-none border-x-0 border-t-0 bg-surface-subtle px-4 sm:px-6"
			role="note"
			data-print-hide="true"
		>
			<InfoIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
			<AlertDescription className="flex-1">
				You&apos;re viewing a sample resume. Edit freely or start a blank page — everything stays on
				your device.
			</AlertDescription>
			<Button
				variant="ghost"
				size="icon-sm"
				className="-my-1 shrink-0"
				aria-label="Dismiss sample notice"
				onClick={() => {
					void uiStore.getState().dismissSampleBanner().catch(onError);
				}}
			>
				<XIcon />
			</Button>
		</Alert>
	);
}

function SaveError({ onError }: { onError: (error: unknown) => void }) {
	const error = useStore(editorStore, (state) => state.saveError);
	if (!error) return null;

	return (
		<Alert
			variant="destructive"
			className="rounded-none border-x-0 px-4 sm:px-6"
			data-print-hide="true"
		>
			<CircleAlertIcon />
			<AlertTitle>Changes are unsaved</AlertTitle>
			<AlertDescription className="flex flex-wrap items-center gap-2">
				<span>{error.message}</span>
				{!(error instanceof ResumeSaveConflictError) && (
					<Button
						variant="outline"
						size="sm"
						onClick={() => {
							void editorStore.getState().flush().catch(onError);
						}}
					>
						Retry save
					</Button>
				)}
				<Button
					variant="outline"
					size="sm"
					onClick={() => {
						try {
							exportActiveResume();
						} catch (cause) {
							onError(cause);
						}
					}}
				>
					Export draft
				</Button>
			</AlertDescription>
		</Alert>
	);
}

function EmptyWorkspace({
	onCreateSample,
	onError,
	onImport,
}: {
	onCreateSample: () => void;
	onError: (error: unknown) => void;
	onImport: () => void;
}) {
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	return (
		<Empty className="mx-auto max-w-lg flex-1" data-print-hide="true">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<FilePlus2Icon />
				</EmptyMedia>
				<EmptyTitle role="heading" aria-level={2}>
					No pages yet
				</EmptyTitle>
				<EmptyDescription>Try the editor with a fictional resume.</EmptyDescription>
			</EmptyHeader>
			<EmptyContent className="flex-row flex-wrap justify-center">
				<Button type="button" disabled={busy} onClick={onCreateSample}>
					Create sample resume
				</Button>
				<Button
					variant="outline"
					disabled={busy}
					onClick={() => {
						void editorStore.getState().createResume().catch(onError);
					}}
				>
					New blank
				</Button>
				<Button id="empty-workspace-import" variant="outline" disabled={busy} onClick={onImport}>
					<UploadIcon data-icon="inline-start" />
					Import JSON
				</Button>
			</EmptyContent>
		</Empty>
	);
}

export default function Workspace() {
	const [attempt, setAttempt] = useState(0);
	const [boot, setBoot] = useState<"loading" | "ready" | "error">("loading");
	const [notice, setNotice] = useState<{ message: string; error: boolean }>();
	const resumeId = useStore(editorStore, (state) => state.metadata?.id);
	const theme = useStore(uiStore, (state) => state.theme);
	const dialog = useStore(uiStore, (state) => {
		const overlay = state.overlay;
		return overlay?.type === "delete" || overlay?.type === "import" ? overlay : null;
	});
	const focusReturn = useRef<string>(undefined);
	const focusEditor = useEditorFocus();
	useTheme(theme);
	useEffect(() => {
		const ui = uiStore.getState();
		if (ui.resumeTitleEdit && ui.resumeTitleEdit.resumeId !== resumeId) {
			ui.closeResumeTitleEdit(ui.resumeTitleEdit);
		}
	}, [resumeId]);

	useEffect(() => {
		let mounted = true;
		void startWorkspace().then(
			() => {
				if (mounted) setBoot("ready");
			},
			() => {
				if (mounted) setBoot("error");
			},
		);
		return () => {
			mounted = false;
		};
	}, [attempt]);

	useEffect(() => {
		const flushOnHide = () => {
			const editor = editorStore.getState();
			if (document.visibilityState === "hidden" && editor.saveStatus === "saving") {
				void editor.flush().catch(() => {
					// The editor store surfaces the error if the user returns to the workspace.
				});
			}
		};

		document.addEventListener("visibilitychange", flushOnHide);
		return () => document.removeEventListener("visibilitychange", flushOnHide);
	}, []);

	const onError = useCallback((cause: unknown) => {
		setNotice({
			error: true,
			message: cause instanceof Error ? cause.message : "The operation failed. Try again.",
		});
	}, []);
	const openDialog = useCallback((type: "delete" | "import", triggerId: string, id?: string) => {
		focusReturn.current = triggerId;
		const { setOverlay } = uiStore.getState();
		if (type === "import") setOverlay({ type });
		else if (id) setOverlay({ type, resumeId: id });
	}, []);
	const closeDialog = useCallback(() => uiStore.getState().setOverlay(null), []);
	const restoreFocus = useCallback((event: Event) => {
		event.preventDefault();
		const target = focusReturn.current && document.getElementById(focusReturn.current);
		if (target instanceof HTMLButtonElement && !target.disabled) target.focus();
		else document.getElementById("resume-switcher")?.focus();
	}, []);
	const print = useCallback(() => {
		void printActiveResume().catch(onError);
	}, [onError]);
	const canPrint = Boolean(resumeId);
	useKeyboardShortcuts({ print, ready: boot === "ready", canPrint });

	if (boot !== "ready") {
		return (
			<main className="grid min-h-dvh place-items-center px-4" data-print-hide="true">
				{boot === "error" ? (
					<Alert variant="destructive" className="max-w-md">
						<CircleAlertIcon />
						<AlertTitle>Could not open local storage</AlertTitle>
						<AlertDescription>
							<Button
								variant="outline"
								size="sm"
								onClick={() => {
									setBoot("loading");
									setAttempt((value) => value + 1);
								}}
							>
								Try again
							</Button>
						</AlertDescription>
					</Alert>
				) : (
					<p role="status" className="text-sm text-muted-foreground">
						Opening local resumes…
					</p>
				)}
			</main>
		);
	}

	return (
		<TooltipProvider delayDuration={400}>
			<div
				className="workspace-shell flex min-h-dvh flex-col lg:h-dvh"
				data-resume-print-flow="true"
			>
				<a
					href="#workspace-main"
					className="sr-only focus:not-sr-only focus:fixed focus:inset-s-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:outline-2 focus:outline-offset-2 focus:outline-ring"
					data-print-hide="true"
				>
					Skip to workspace
				</a>
				<WorkspaceToolbar
					onError={onError}
					openDialog={openDialog}
					print={print}
					canPrint={canPrint}
				/>
				<SampleBanner onError={onError} />
				<SaveError onError={onError} />
				{notice && (
					<Alert
						role={notice.error ? "alert" : "status"}
						variant={notice.error ? "destructive" : "default"}
						className="flex items-center gap-3 rounded-none border-x-0 px-4 sm:px-6"
						data-print-hide="true"
					>
						<AlertDescription className="flex-1">{notice.message}</AlertDescription>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Dismiss message"
							onClick={() => setNotice(undefined)}
						>
							<XIcon />
						</Button>
					</Alert>
				)}
				<main
					id="workspace-main"
					tabIndex={-1}
					className="flex min-h-0 flex-1 flex-col"
					data-resume-print-flow="true"
				>
					{resumeId ? (
						<WorkspacePanes onError={onError} />
					) : (
						<EmptyWorkspace
							onCreateSample={() => {
								void editorStore
									.getState()
									.createSampleResume()
									.then(() => {
										uiStore.getState().setMode("edit");
										focusEditor("resume-heading");
									})
									.catch(onError);
							}}
							onError={onError}
							onImport={() => openDialog("import", "empty-workspace-import")}
						/>
					)}
				</main>
				<footer
					className="workspace-footer border-t bg-surface px-4 py-2.5 text-xs text-muted-foreground sm:px-6"
					data-print-hide="true"
				>
					Local-first · Your data never leaves this browser.
				</footer>
			</div>
			{dialog && (
				<Suspense fallback={null}>
					<WorkspaceDialogs
						kind={dialog.type}
						id={"resumeId" in dialog ? dialog.resumeId : undefined}
						title={editorStore.getState().draft?.title ?? ""}
						onClose={closeDialog}
						restoreFocus={restoreFocus}
						onImported={(count) =>
							setNotice({
								error: false,
								message: `${count} ${count === 1 ? "resume" : "resumes"} imported.`,
							})
						}
					/>
				</Suspense>
			)}
		</TooltipProvider>
	);
}
