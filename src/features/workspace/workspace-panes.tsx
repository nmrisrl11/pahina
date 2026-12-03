import { EyeIcon, EyeOffIcon, FileTextIcon, PencilIcon } from "lucide-react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PreviewPane } from "@/features/preview/preview-pane";
import type { SheetPreset } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

function EditorPane({ onRename }: { onRename: () => void }) {
	const title = useStore(editorStore, (state) => state.draft?.title);
	const sections = useStore(editorStore, (state) => state.draft?.sectionOrder);
	const busy = useStore(editorStore, (state) => state.isTransitioning);

	return (
		<section
			className="mx-auto flex w-full max-w-xl flex-col gap-7"
			aria-labelledby="resume-heading"
		>
			<div className="flex items-start justify-between gap-3">
				<h1
					id="resume-heading"
					className="min-w-0 font-display text-4xl leading-tight wrap-anywhere sm:text-5xl"
				>
					{title}
				</h1>
				<Button
					id="editor-rename"
					variant="ghost"
					size="icon"
					disabled={busy}
					aria-label="Rename active resume"
					onClick={onRename}
				>
					<PencilIcon />
				</Button>
			</div>
			<div>
				<h2 className="pb-2 text-sm font-medium">Resume sections</h2>
				<ul className="divide-y border-y">
					<li className="flex items-center gap-3 py-3 text-sm">
						<FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
						Header &amp; Contact
					</li>
					{sections?.map(({ id, title, visible }) => {
						const Icon = visible ? EyeIcon : EyeOffIcon;
						return (
							<li key={id} className="flex items-center gap-3 py-3 text-sm">
								<Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
								<span className="wrap-anywhere">{title}</span>
								{!visible && (
									<span className="ml-auto shrink-0 text-xs text-muted-foreground">Hidden</span>
								)}
							</li>
						);
					})}
				</ul>
			</div>
		</section>
	);
}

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
					<EditorPane onRename={onRename} />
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
