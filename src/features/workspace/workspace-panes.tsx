import { useStore } from "zustand";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResumeEditor } from "@/features/editor/resume-editor";
import { PreviewPane } from "@/features/preview/preview-pane";
import type { SheetPreset } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

export function WorkspacePanes({
	onRename,
	onError,
	onPrintReady,
}: {
	onRename: () => void;
	onError: (error: unknown) => void;
	onPrintReady: (preset: SheetPreset | null) => void;
}) {
	const mode = useStore(uiStore, (state) => state.mode);
	const resumeId = useStore(editorStore, (state) => state.metadata?.id);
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
				<TabsList aria-label="Workspace view" className="w-full">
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
					className="min-w-0 bg-background p-5 data-[state=inactive]:hidden sm:p-8 lg:overflow-y-auto lg:overscroll-contain lg:data-[state=inactive]:block"
					data-print-hide="true"
				>
					<ResumeEditor key={resumeId} onRename={onRename} />
				</TabsContent>
				<TabsContent
					value="preview"
					forceMount
					className="flex min-h-0 min-w-0 bg-surface-subtle data-[state=inactive]:hidden lg:border-l lg:data-[state=inactive]:flex"
					data-resume-print-flow="true"
				>
					<PreviewPane onError={onError} onPrintReady={onPrintReady} />
				</TabsContent>
			</div>
		</Tabs>
	);
}
