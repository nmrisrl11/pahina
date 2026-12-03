import { CircleAlertIcon, XIcon } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
	Outlet,
	useBlocker,
	useLocation,
	useMatch,
	useNavigate,
	type BlockerFunction,
} from "react-router";
import { useStore } from "zustand";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ResumeSaveConflictError } from "@/db/repositories/resume-repository";
import { exportActiveResume } from "@/features/workspace/workspace-backup";
import {
	resumePath,
	resumeRowId,
	type DialogRequest,
	type WorkspaceContext,
} from "@/features/workspace/workspace-navigation";
import { useTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const WorkspaceDialogs = lazy(() => import("@/features/workspace/workspace-dialogs"));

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

export default function Workspace() {
	const [notice, setNotice] = useState<{ message: string; error: boolean }>();
	const theme = useStore(uiStore, (state) => state.theme);
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const dialog = useStore(uiStore, (state) => {
		const overlay = state.overlay;
		return overlay?.type === "delete" || overlay?.type === "import" || overlay?.type === "rename"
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

	useEffect(() => {
		const flushOnHide = () => {
			const editor = editorStore.getState();
			if (document.visibilityState === "hidden" && editor.saveStatus === "saving") {
				void editor.flush().catch(() => {
					// The workspace surfaces the error if the user returns.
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
		(target || fallback || document.getElementById("workspace-main"))?.focus();
	}, []);
	const focusLibrary = useCallback(() => {
		const last = lastEditorId.current;
		if (!last && isInitialLocation) return;
		const row = last && document.getElementById(resumeRowId(last));
		(row || document.getElementById("library-heading"))?.focus();
	}, [isInitialLocation]);

	const context: WorkspaceContext = { isInitialLocation, onError, openDialog, focusLibrary };
	return (
		<TooltipProvider delayDuration={400}>
			<div
				className={cn(
					"workspace-shell flex min-h-(--workspace-height) flex-col",
					editorId && "lg:h-(--workspace-height)",
				)}
				data-resume-print-flow="true"
			>
				<a
					href="#workspace-main"
					onClick={(event) => {
						event.preventDefault();
						document.getElementById("workspace-main")?.focus();
					}}
					className="sr-only focus:not-sr-only focus:fixed focus:inset-s-4 focus:top-[calc(var(--workspace-top-inset,0px)+1rem)] focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground focus:outline-2 focus:outline-offset-2 focus:outline-ring"
					data-print-hide="true"
				>
					Skip to workspace
				</a>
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
				<Outlet context={context} />
				<footer
					className="workspace-footer border-t bg-surface px-4 py-2.5 text-xs text-muted-foreground sm:px-6"
					data-print-hide="true"
				>
					Local-first · Your resumes stay in this browser.
				</footer>
			</div>
			{dialog && (
				<Suspense fallback={null}>
					<WorkspaceDialogs
						kind={dialog.type}
						id={"resumeId" in dialog ? dialog.resumeId : undefined}
						title={"title" in dialog ? dialog.title : ""}
						onClose={closeDialog}
						restoreFocus={restoreFocus}
						onDeleted={(id) => {
							if (editorId === id) {
								void navigate("/", { replace: true });
							} else if (focusReturn.current?.fallbackId) {
								focusReturn.current = { triggerId: focusReturn.current.fallbackId };
							}
						}}
						onImported={(count) => {
							setNotice({
								error: false,
								message: `${count} ${count === 1 ? "resume" : "resumes"} imported.`,
							});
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
