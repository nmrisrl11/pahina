import { EyeIcon, EyeOffIcon, FileTextIcon, PencilIcon } from "lucide-react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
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

function PreviewPane({ onError }: { onError: (error: unknown) => void }) {
	const zoom = useStore(uiStore, (state) => state.previewZoom);
	const paperSize = useStore(editorStore, (state) => state.draft?.appearance.paperSize);
	return (
		<section className="flex min-w-0 flex-1 flex-col" aria-labelledby="preview-heading">
			<header
				className="flex flex-wrap items-center justify-between gap-3 border-b bg-surface px-4 py-2.5 sm:px-6"
				data-print-hide="true"
			>
				<div className="flex items-baseline gap-2">
					<h2 id="preview-heading" className="text-sm font-medium">
						Preview
					</h2>
					<span className="font-mono text-xs text-muted-foreground">
						{paperSize === "letter" ? "Letter" : "A4"}
					</span>
				</div>
				<ToggleGroup
					type="single"
					size="sm"
					variant="outline"
					aria-label="Preview zoom"
					value={String(zoom)}
					onValueChange={(value) => {
						if (value === "fit" || value === "75" || value === "100") {
							void uiStore
								.getState()
								.setPreviewZoom(value === "fit" ? value : value === "75" ? 75 : 100)
								.catch(onError);
						}
					}}
				>
					<ToggleGroupItem value="fit">Fit</ToggleGroupItem>
					<ToggleGroupItem value="75">75%</ToggleGroupItem>
					<ToggleGroupItem value="100">100%</ToggleGroupItem>
				</ToggleGroup>
			</header>
			<div
				className="min-w-0 flex-1 overflow-auto overscroll-contain px-4 py-7 sm:px-7 sm:py-9"
				data-print-hide="true"
			>
				<div
					className={cn(
						"workspace-paper mx-auto grid aspect-210/297 place-items-center border p-6 text-center data-[paper=letter]:aspect-8.5/11",
						zoom === "fit" ? "w-full max-w-116" : zoom === 75 ? "w-[157.5mm]" : "w-[210mm]",
						paperSize === "letter" && zoom === 75 && "w-153",
						paperSize === "letter" && zoom === 100 && "w-204",
					)}
					data-paper={paperSize}
				>
					<p className="text-sm">Live resume preview will appear here.</p>
				</div>
			</div>
		</section>
	);
}

export function WorkspacePanes({
	onRename,
	onError,
}: {
	onRename: () => void;
	onError: (error: unknown) => void;
}) {
	const mode = useStore(uiStore, (state) => state.mode);
	return (
		<Tabs
			value={mode}
			onValueChange={(value) => {
				if (value === "edit" || value === "preview") uiStore.getState().setMode(value);
			}}
			className="min-h-0 flex-1 gap-0"
		>
			<div className="border-b bg-surface px-4 py-2.5 lg:hidden" data-print-hide="true">
				<TabsList aria-label="Workspace view" className="w-full">
					<TabsTrigger value="edit">Edit</TabsTrigger>
					<TabsTrigger value="preview">Preview</TabsTrigger>
				</TabsList>
			</div>
			<div className="min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(0,46fr)_minmax(0,54fr)]">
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
				>
					<PreviewPane onError={onError} />
				</TabsContent>
			</div>
		</Tabs>
	);
}
