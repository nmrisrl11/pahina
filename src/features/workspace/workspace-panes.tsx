import { useId } from "react";
import { useStore } from "zustand";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResumeEditor } from "@/features/editor/resume-editor";
import { PreviewPane } from "@/features/preview/preview-pane";
import { useWideWorkspace } from "@/hooks/use-wide-workspace";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

export function WorkspacePanes({ onError }: { onError: (error: unknown) => void }) {
	const mode = useStore(uiStore, (state) => state.mode);
	const resumeId = useStore(editorStore, (state) => state.metadata?.id);
	const desktop = useWideWorkspace();
	const id = useId();
	const editTab = `${id}-edit-tab`;
	const editPanel = `${id}-edit-panel`;
	const previewTab = `${id}-preview-tab`;
	const previewPanel = `${id}-preview-panel`;
	const panelClass =
		"flex-1 text-sm outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
	return (
		<Tabs
			value={mode}
			onValueChange={(value) => {
				if (value === "edit" || value === "preview") uiStore.getState().setMode(value);
			}}
			className="min-h-0 flex-1 gap-0"
			data-resume-print-flow="true"
		>
			<div className="border-b bg-surface px-4 py-2.5 lg:hidden" data-print-hide="true">
				<TabsList aria-label="Workspace view" className="w-full pointer-coarse:h-11">
					<TabsTrigger value="edit" id={editTab} aria-controls={editPanel}>
						Edit
					</TabsTrigger>
					<TabsTrigger value="preview" id={previewTab} aria-controls={previewPanel}>
						Preview
					</TabsTrigger>
				</TabsList>
			</div>
			<div
				className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,46fr)_minmax(0,54fr)]"
				data-resume-print-flow="true"
			>
				{/* Both panels stay mounted for desktop split view and print. */}
				<div
					id={editPanel}
					role={desktop ? "region" : "tabpanel"}
					aria-label={desktop ? "Scrollable resume editor" : undefined}
					aria-labelledby={desktop ? undefined : editTab}
					tabIndex={0}
					data-state={mode === "edit" ? "active" : "inactive"}
					className={`${panelClass} subtle-scrollbar min-w-0 bg-background p-5 data-[state=inactive]:hidden sm:p-8 lg:overflow-y-auto lg:overscroll-contain lg:data-[state=inactive]:block`}
					data-print-hide="true"
				>
					<ResumeEditor key={resumeId} />
				</div>
				<div
					id={previewPanel}
					role={desktop ? undefined : "tabpanel"}
					aria-labelledby={desktop ? undefined : previewTab}
					tabIndex={desktop ? undefined : 0}
					data-state={mode === "preview" ? "active" : "inactive"}
					className={`${panelClass} flex min-h-0 min-w-0 bg-surface-subtle data-[state=inactive]:hidden lg:border-l lg:data-[state=inactive]:flex`}
					data-resume-print-flow="true"
				>
					<PreviewPane onError={onError} visible={desktop || mode === "preview"} />
				</div>
			</div>
		</Tabs>
	);
}
