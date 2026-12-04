import { useEffect, useRef, useState } from "react";
import {
	isRouteErrorResponse,
	useLocation,
	useMatch,
	useNavigate,
	useNavigation,
	useRouteError,
} from "react-router";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { LibraryLink } from "@/features/library/library-link";
import { exportActiveResume } from "@/features/workspace/workspace-backup";
import { WorkspaceStorageError } from "@/features/workspace/workspace-loaders";
import { WorkspaceRecovery } from "@/features/workspace/workspace-states";
import { AppFeatureLoadError } from "@/lib/load-app-feature";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

function RetryRoute({
	storage,
	editor,
	feature,
}: {
	storage: boolean;
	editor: boolean;
	feature: boolean;
}) {
	const [exportFailed, setExportFailed] = useState(false);
	const [reloadFailed, setReloadFailed] = useState(false);
	const canExportDraft = useStore(
		editorStore,
		({ draft, saveStatus }) =>
			Boolean(draft) && (saveStatus === "saving" || saveStatus === "error"),
	);
	const location = useLocation();
	const navigate = useNavigate();
	const retrying = useNavigation().state !== "idle";
	const title = feature
		? "This part of Pahina couldn’t load"
		: storage
			? "Couldn’t open local storage"
			: editor
				? "The editor stopped unexpectedly"
				: "Pahina couldn’t open this view";
	const description = feature
		? "Reload Pahina to get the files it needs."
		: storage
			? "Pahina couldn’t read the resumes stored in this browser. Try opening the workspace again."
			: editor
				? "Restart the editor to continue working on your resume."
				: "Try opening the workspace again.";
	return (
		<WorkspaceRecovery title={title} description={description}>
			<div className="flex w-full flex-wrap justify-center gap-2">
				<Button
					type="button"
					className="page-state-action touch-manipulation aria-disabled:opacity-50"
					aria-disabled={retrying}
					onClick={() => {
						if (retrying) return;
						if (feature) {
							void editorStore
								.getState()
								.flush()
								.then(() => window.location.reload())
								.catch(() => setReloadFailed(true));
							return;
						}
						uiStore.getState().setOverlay(null);
						void navigate(location.pathname + location.search, { replace: true });
					}}
				>
					{feature ? "Reload Pahina" : editor && !storage ? "Restart editor" : "Try again"}
				</Button>
				{canExportDraft && (
					<Button
						type="button"
						variant="supporting"
						className="page-state-action touch-manipulation"
						onClick={() => {
							try {
								exportActiveResume();
								setExportFailed(false);
							} catch {
								setExportFailed(true);
							}
						}}
					>
						Export draft
					</Button>
				)}
			</div>
			<p role="status" className="sr-only">
				{retrying ? "Opening workspace…" : ""}
			</p>
			{exportFailed && (
				<p role="alert" className="text-sm text-danger">
					Couldn’t export the draft. Try again.
				</p>
			)}
			{reloadFailed && (
				<p role="alert" className="text-sm text-danger">
					Couldn’t save your changes. Export your draft before reloading.
				</p>
			)}
		</WorkspaceRecovery>
	);
}

export function WorkspaceRouteError() {
	const error = useRouteError();
	const editor = Boolean(useMatch("/resume/:id"));
	return (
		<RetryRoute
			storage={error instanceof WorkspaceStorageError}
			feature={error instanceof AppFeatureLoadError}
			editor={editor}
		/>
	);
}

export function EditorRouteError() {
	const error = useRouteError();
	if (isRouteErrorResponse(error) && error.status === 404) {
		return (
			<WorkspaceRecovery
				title="Resume not found"
				description="This resume isn’t saved in this browser."
			>
				<Button asChild className="page-state-action">
					<LibraryLink replace>Library</LibraryLink>
				</Button>
			</WorkspaceRecovery>
		);
	}
	return (
		<RetryRoute
			storage={error instanceof WorkspaceStorageError}
			feature={error instanceof AppFeatureLoadError}
			editor
		/>
	);
}

export function RouteNotFound() {
	const heading = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		heading.current?.focus();
	}, []);
	return (
		<main id="workspace-main" tabIndex={-1} className="page-state flex-1" data-print-hide="true">
			<div className="page-state-art" aria-hidden="true">
				<span className="page-state-sheet page-state-sheet-outline" />
				<span className="page-state-sheet page-state-sheet-shifted" />
			</div>
			<div className="page-state-copy">
				<h1 className="page-state-heading" tabIndex={-1} ref={heading}>
					Page not found
				</h1>
				<p className="page-state-description">This address doesn’t lead to a page in Pahina.</p>
			</div>
			<Button asChild className="page-state-action">
				<LibraryLink replace>Open Pahina</LibraryLink>
			</Button>
		</main>
	);
}
