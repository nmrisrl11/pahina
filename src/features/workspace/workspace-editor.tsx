import { InfoIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLoaderData, useNavigate, useOutletContext, useParams } from "react-router";
import { useStore } from "zustand";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useEditorFocus } from "@/features/editor/editor-controls";
import { printActiveResume } from "@/features/workspace/workspace-commands";
import type { loadResume } from "@/features/workspace/workspace-loaders";
import { resumePath, type WorkspaceContext } from "@/features/workspace/workspace-navigation";
import { WorkspacePanes } from "@/features/workspace/workspace-panes";
import { WorkspaceToolbar } from "@/features/workspace/workspace-toolbar";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

function SampleBanner({ onError }: { onError: (error: unknown) => void }) {
	// Keep the banner in place when the first autosave marks the resume as edited.
	const [startedAsSample] = useState(() => editorStore.getState().metadata?.isSample);
	const dismissed = useStore(uiStore, (state) => state.hasDismissedSampleBanner);
	if (!startedAsSample || dismissed) return null;

	return (
		<Alert
			className="flex items-start gap-2.5 rounded-none border-x-0 border-t-0 bg-surface-subtle px-4 sm:px-6"
			role="note"
			data-print-hide="true"
		>
			<InfoIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
			<AlertDescription className="flex-1">
				This resume started as a sample. Edit it or start a new one.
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

export function Component() {
	const { id } = useParams();
	const { isInitialLocation, onError, openDialog, showNotice } =
		useOutletContext<WorkspaceContext>();
	const activeId = useStore(editorStore, (state) => state.metadata?.id);
	const canPrint = activeId === id;
	const CoverLetterWorkspace =
		useLoaderData<Awaited<ReturnType<typeof loadResume>>>()?.CoverLetterWorkspace;
	const coverLetter = Boolean(CoverLetterWorkspace);
	const navigate = useNavigate();
	const focusEditor = useEditorFocus();
	const openResume = useCallback(
		(resumeId: string) => {
			void navigate(resumePath(resumeId));
		},
		[navigate],
	);
	const openCoverLetter = useCallback(() => {
		void navigate({ search: "?document=cover-letter" });
	}, [navigate]);
	const print = useCallback(() => {
		void printActiveResume().catch(onError);
	}, [onError]);
	useKeyboardShortcuts({ print, ready: canPrint && !coverLetter, canPrint });

	useEffect(() => {
		if (!canPrint || coverLetter) return;
		uiStore.getState().setMode("edit");
		if (!isInitialLocation) focusEditor("resume-heading");
	}, [canPrint, coverLetter, id, isInitialLocation, focusEditor]);

	if (CoverLetterWorkspace && canPrint && activeId) {
		return (
			<CoverLetterWorkspace
				key={activeId}
				resumeId={activeId}
				focusOnOpen={!isInitialLocation}
				showNotice={showNotice}
				onError={onError}
			/>
		);
	}

	return (
		<>
			<WorkspaceToolbar
				onError={onError}
				openDialog={openDialog}
				showNotice={showNotice}
				onOpenResume={openResume}
				onOpenCoverLetter={openCoverLetter}
				print={print}
				canPrint={canPrint}
			/>
			{canPrint && <SampleBanner key={id} onError={onError} />}
			<main
				id="workspace-main"
				tabIndex={-1}
				className="flex min-h-0 flex-1 flex-col"
				data-resume-print-flow="true"
			>
				{canPrint ? (
					<WorkspacePanes onError={onError} />
				) : (
					<p role="status" className="p-6 text-sm text-muted-foreground">
						Opening resume…
					</p>
				)}
			</main>
		</>
	);
}

export { EditorRouteError as ErrorBoundary } from "@/features/workspace/workspace-route-errors";
