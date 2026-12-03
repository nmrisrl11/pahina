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
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

function RetryRoute({ storage, editor }: { storage: boolean; editor: boolean }) {
	const [exportFailed, setExportFailed] = useState(false);
	const canExportDraft = useStore(
		editorStore,
		({ draft, saveStatus }) =>
			Boolean(draft) && (saveStatus === "saving" || saveStatus === "error"),
	);
	const location = useLocation();
	const navigate = useNavigate();
	const retrying = useNavigation().state !== "idle";
	const title = storage
		? "Couldn’t open local storage"
		: editor
			? "The editor stopped unexpectedly"
			: "Pahina couldn’t open this view";
	const description = storage
		? "Pahina couldn’t read the resumes stored in this browser. Try opening the workspace again."
		: editor
			? "Restart the editor to continue working on your resume."
			: "Try opening the workspace again.";
	return (
		<WorkspaceRecovery title={title} description={description}>
			<div className="flex flex-wrap justify-center gap-2">
				<Button
					type="button"
					size="lg"
					className="touch-manipulation aria-disabled:opacity-50 pointer-coarse:min-h-11"
					aria-disabled={retrying}
					onClick={() => {
						if (retrying) return;
						uiStore.getState().setOverlay(null);
						void navigate(location.pathname + location.search, { replace: true });
					}}
				>
					{editor && !storage ? "Restart editor" : "Try again"}
				</Button>
				{canExportDraft && (
					<Button
						type="button"
						size="lg"
						variant="outline"
						className="touch-manipulation pointer-coarse:min-h-11"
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
		</WorkspaceRecovery>
	);
}

export function WorkspaceRouteError() {
	const error = useRouteError();
	const editor = Boolean(useMatch("/resume/:id"));
	return <RetryRoute storage={error instanceof WorkspaceStorageError} editor={editor} />;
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
	return <RetryRoute storage={error instanceof WorkspaceStorageError} editor />;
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
