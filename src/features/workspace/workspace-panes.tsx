import { useStore } from "zustand";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResumeEditor } from "@/features/editor/resume-editor";
import { PreviewPane } from "@/features/preview/preview-pane";
import { useWideWorkspace } from "@/hooks/use-wide-workspace";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

export function WorkspacePanes({ onError }: { onError: (error: unknown) => void }) {
	const mode = useStore(uiStore, (state) => state.mode);
	const resumeId = useStore(editorStore, (state) => state.metadata?.id);
	const desktop = useWideWorkspace();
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
					<TabsTrigger value="edit">Edit</TabsTrigger>
					<TabsTrigger value="preview">Preview</TabsTrigger>
				</TabsList>
			</div>
			<div
				className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,46fr)_minmax(0,54fr)]"
				data-resume-print-flow="true"
			>
				<TabsContent
					value="edit"
					forceMount
					{...(desktop && {
						role: "region",
						"aria-label": "Scrollable resume editor",
						"aria-labelledby": undefined,
					})}
					className="subtle-scrollbar min-w-0 bg-background p-5 data-[state=inactive]:hidden sm:p-8 lg:overflow-y-auto lg:overscroll-contain lg:data-[state=inactive]:block"
					data-print-hide="true"
				>
					<ResumeEditor key={resumeId} />
				</TabsContent>
				<TabsContent
					value="preview"
					forceMount
					{...(desktop && { role: undefined, "aria-labelledby": undefined, tabIndex: undefined })}
					className="flex min-h-0 min-w-0 bg-surface-subtle data-[state=inactive]:hidden lg:border-l lg:data-[state=inactive]:flex"
					data-resume-print-flow="true"
				>
					<PreviewPane onError={onError} />
				</TabsContent>
			</div>
		</Tabs>
	);
}
