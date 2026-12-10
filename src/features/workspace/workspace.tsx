import { CircleAlertIcon } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
	Outlet,
	useBlocker,
	useLocation,
	useMatch,
	useNavigate,
	type BlockerFunction,
} from "react-router";
import { useStore } from "zustand";
import { GitHubIcon } from "@/components/github-icon";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ResumeSaveConflictError } from "@/db/repositories/resume-repository";
import { exportActiveDraft } from "@/features/workspace/workspace-backup";
import { InstallPahina } from "@/features/workspace/install-pahina";
import {
	resumePath,
	resumeRowId,
	type DialogRequest,
	type WorkspaceContext,
} from "@/features/workspace/workspace-navigation";
import {
	WorkspaceNotices,
	type WorkspaceNotice,
	type WorkspaceSuccess,
} from "@/features/workspace/workspace-notices";
import { useTheme } from "@/hooks/use-theme";
import { AppFeatureLoadError, loadAppFeature } from "@/lib/load-app-feature";
import { observeOfflineApp } from "@/lib/offline-app";
import { cn } from "@/lib/utils";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const WorkspaceDialogs = lazy(() =>
	loadAppFeature(() => import("@/features/workspace/workspace-dialogs")),
);

function SaveError({ onError }: { onError: (error: unknown) => void }) {
	const error = useStore(editorStore, (state) => state.saveError);
	if (!error) return null;

	return (
		<Alert variant="destructive" className="pointer-events-auto" data-print-hide="true">
			<CircleAlertIcon />
			<AlertTitle>Changes are unsaved</AlertTitle>
			<AlertDescription className="flex flex-wrap items-center gap-2">
				<span>{error.message}</span>
				{!(error instanceof ResumeSaveConflictError) && (
					<Button
						variant="supporting"
						size="sm"
						onClick={() => {
							void editorStore.getState().flush().catch(onError);
						}}
					>
						Retry save
					</Button>
				)}
				<Button
					variant="supporting"
					size="sm"
					onClick={() => {
						try {
							exportActiveDraft();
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

export default function Workspace() {
	const [notice, setNotice] = useState<WorkspaceNotice>();
	const [selectionToolbar, setSelectionToolbar] = useState<HTMLDivElement | null>(null);
	const shell = useRef<HTMLDivElement>(null);
	const theme = useStore(uiStore, (state) => state.theme);
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const dialog = useStore(uiStore, (state) => {
		const overlay = state.overlay;
		return overlay?.type === "delete" ||
			overlay?.type === "delete-many" ||
			overlay?.type === "import" ||
			overlay?.type === "transfer" ||
			overlay?.type === "rename"
			? overlay
			: null;
	});
	const navigate = useNavigate();
	const location = useLocation();
	const { pathname } = location;
	// Back can reuse the initial history key after an in-app navigation.
	const [initialLocation] = useState(location);
	const isInitialLocation = location === initialLocation;
	const editorId = useMatch("/resume/:id")?.params.id;
	const focusReturn = useRef<Pick<DialogRequest, "triggerId" | "fallbackId"> | null>(null);
	const lastEditorId = useRef<string | undefined>(undefined);
	useTheme(theme);

	const blocker = useBlocker(
		useCallback<BlockerFunction>(({ currentLocation, nextLocation }) => {
			if (currentLocation.pathname === nextLocation.pathname) return false;
			const editor = editorStore.getState();
			return (
				editor.isTransitioning || editor.saveStatus === "saving" || editor.saveStatus === "error"
			);
		}, []),
	);

	useEffect(() => {
		if (blocker.state !== "blocked" || busy) return;
		let active = true;
		void editorStore
			.getState()
			.flush()
			.then(
				() => {
					if (active) blocker.proceed();
				},
				() => {
					if (active) blocker.reset();
				},
			);
		return () => {
			active = false;
		};
	}, [blocker, busy]);

	useEffect(() => {
		if (editorId) lastEditorId.current = editorId;
		const ui = uiStore.getState();
		ui.setOverlay(null);
		if (ui.resumeTitleEdit) ui.closeResumeTitleEdit(ui.resumeTitleEdit);
	}, [editorId, pathname]);

	const onError = useCallback((cause: unknown) => {
		setNotice({
			error: true,
			message: cause instanceof Error ? cause.message : "The operation failed. Try again.",
			canReload: cause instanceof AppFeatureLoadError,
		});
	}, []);
	const showNotice = useCallback((next: WorkspaceSuccess) => {
		setNotice((current) => (current?.canReload ? current : { ...next }));
	}, []);
	useEffect(() => observeOfflineApp(showNotice), [showNotice]);
	const dismissNotice = useCallback((dismissed: WorkspaceNotice) => {
		setNotice((current) => (current === dismissed ? undefined : current));
	}, []);
	const openDialog = useCallback(({ triggerId, fallbackId, ...dialog }: DialogRequest) => {
		focusReturn.current = { triggerId, fallbackId };
		uiStore.getState().setOverlay(dialog);
	}, []);
	const closeDialog = useCallback(() => uiStore.getState().setOverlay(null), []);
	const restoreFocus = useCallback((event: Event) => {
		event.preventDefault();
		const request = focusReturn.current;
		const target = request && document.getElementById(request.triggerId);
		const fallback = request?.fallbackId && document.getElementById(request.fallbackId);
		const focusTarget = target && !target.matches(":disabled") ? target : fallback;
		(focusTarget || document.getElementById("workspace-main"))?.focus();
	}, []);
	const focusLibrary = useCallback(() => {
		const last = lastEditorId.current;
		if (!last && isInitialLocation) return;
		const row = last && document.getElementById(resumeRowId(last));
		(row || document.getElementById("library-heading"))?.focus();
	}, [isInitialLocation]);

	const context = useMemo<WorkspaceContext>(
		() => ({
			isInitialLocation,
			onError,
			openDialog,
			focusLibrary,
			showNotice,
			setSelectionToolbar,
		}),
		[isInitialLocation, onError, openDialog, focusLibrary, showNotice],
	);
	return (
		<TooltipProvider delayDuration={400}>
			<div
				ref={shell}
				className={cn(
					"workspace-shell flex min-h-(--workspace-height) flex-col",
					editorId && "lg:h-(--workspace-height)",
				)}
				data-resume-print-flow="true"
			>
				<a
					href="#workspace-main"
					title="Skip to workspace"
					onClick={(event) => {
						event.preventDefault();
						document.getElementById("workspace-main")?.focus();
					}}
					className="sr-only focus:not-sr-only focus:fixed focus:inset-s-4 focus:top-[calc(var(--workspace-top-inset,0px)+1rem)] focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:outline-2 focus:outline-offset-2 focus:outline-ring"
					data-print-hide="true"
				>
					Skip to workspace
				</a>
				<Outlet context={context} />
				<footer
					className="workspace-footer grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t bg-surface px-3 py-2.5 text-xs text-muted-foreground sm:px-6"
					data-print-hide="true"
				>
					<p className="min-w-0 wrap-anywhere">
						A free ATS-friendly resume builder. Your resumes stay in this browser.
					</p>
					<div className="flex items-center gap-1.5">
						<InstallPahina onError={onError} />
						<Tooltip>
							<TooltipTrigger asChild>
								<a
									href="https://github.com/nmrisrl11/pahina"
									target="_blank"
									rel="noreferrer"
									aria-label="Pahina repository on GitHub"
									title="Pahina repository on GitHub"
									className="inline-flex items-center rounded-sm transition-colors duration-150 ease-out hover:text-foreground focus-visible:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
								>
									<span title="" className="grid size-6 place-items-center">
										<GitHubIcon />
									</span>
								</a>
							</TooltipTrigger>
							<TooltipContent side="top" sideOffset={6}>
								Star Pahina on GitHub
							</TooltipContent>
						</Tooltip>
					</div>
				</footer>
			</div>
			<WorkspaceNotices
				notice={notice}
				dismiss={dismissNotice}
				onError={onError}
				toolbar={selectionToolbar}
				shell={shell}
			>
				<SaveError onError={onError} />
			</WorkspaceNotices>
			{dialog && (
				<Suspense fallback={null}>
					<WorkspaceDialogs
						dialog={dialog}
						onClose={closeDialog}
						restoreFocus={restoreFocus}
						onDeleted={(id) => {
							showNotice({ message: "1 resume deleted." });
							if (editorId === id) {
								void navigate("/", { replace: true });
							} else if (focusReturn.current?.fallbackId) {
								focusReturn.current = { triggerId: focusReturn.current.fallbackId };
							}
						}}
						onDeletedMany={(count) => {
							if (dialog.type !== "delete-many") return;
							focusReturn.current = {
								triggerId: dialog.successFocusId,
								fallbackId: "library-heading",
							};
							dialog.onDeleted();
							showNotice({
								message: count
									? `${count.toLocaleString()} ${count === 1 ? "resume" : "resumes"} deleted.`
									: "The selected resumes were already deleted.",
							});
						}}
						onImported={(count, snapshots = 0) => {
							const items = [
								count > 0 && `${count.toLocaleString()} ${count === 1 ? "resume" : "resumes"}`,
								snapshots > 0 &&
									`${snapshots.toLocaleString()} ${snapshots === 1 ? "snapshot" : "snapshots"}`,
							].filter(Boolean);
							showNotice({ message: `${items.join(" and ")} imported.` });
							const activeId = editorStore.getState().metadata?.id;
							if (editorId && activeId !== editorId) {
								void navigate(activeId ? resumePath(activeId) : "/", { replace: true });
							}
						}}
					/>
				</Suspense>
			)}
		</TooltipProvider>
	);
}
