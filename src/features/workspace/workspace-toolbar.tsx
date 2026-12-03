import { useLiveQuery } from "dexie-react-hooks";
import {
	ArrowLeftIcon,
	CheckIcon,
	ChevronDownIcon,
	CircleAlertIcon,
	CopyIcon,
	FileTextIcon,
	PencilIcon,
	PlusIcon,
	Redo2Icon,
	Trash2Icon,
	Undo2Icon,
} from "lucide-react";
import { memo, useRef } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { AtsPanel } from "@/features/ats-panel/ats-panel";
import { LibraryLink } from "@/features/library/library-link";
import { LayoutControls } from "@/features/settings/layout-controls";
import { ThemeMenu } from "@/features/settings/theme-menu";
import { ExportMenu } from "@/features/workspace/export-menu";
import { BackupMenu } from "@/features/workspace/workspace-controls";
import type { WorkspaceContext } from "@/features/workspace/workspace-navigation";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

type ToolbarActions = Pick<WorkspaceContext, "onError" | "openDialog"> & {
	onOpenResume: (id: string) => void;
};

function ResumeList({
	activeId,
	onOpenResume,
}: {
	activeId?: string;
	onOpenResume: (id: string) => void;
}) {
	const resumes = useLiveQuery(() => resumeRepository.listSummaries());
	if (!resumes?.length) return null;

	return (
		<>
			<DropdownMenuLabel>Local resumes</DropdownMenuLabel>
			<DropdownMenuRadioGroup value={activeId} onValueChange={onOpenResume}>
				{resumes.map(({ id, title }) => (
					<DropdownMenuRadioItem key={id} value={id}>
						<FileTextIcon />
						<span className="truncate">{title}</span>
					</DropdownMenuRadioItem>
				))}
			</DropdownMenuRadioGroup>
			<DropdownMenuSeparator />
		</>
	);
}

function ResumeSwitcher({
	disabled,
	onError,
	openDialog,
	onOpenResume,
}: ToolbarActions & { disabled: boolean }) {
	const id = useStore(editorStore, (state) => state.metadata?.id);
	const title = useStore(editorStore, (state) => state.draft?.title);
	const open = useStore(uiStore, (state) => state.overlay?.type === "resume-switcher");
	const renaming = useRef(false);
	const triggerId = "resume-switcher";
	return (
		<DropdownMenu
			open={open}
			onOpenChange={(next) => {
				const { overlay, setOverlay } = uiStore.getState();
				if (next || overlay?.type === "resume-switcher")
					setOverlay(next ? { type: "resume-switcher" } : null);
			}}
		>
			<DropdownMenuTrigger asChild>
				<Button
					id={triggerId}
					variant="outline"
					disabled={disabled}
					className="min-w-[min(100%,6rem)] grow basis-0 sm:max-w-54"
					aria-label={title ? `Resume switcher: ${title}` : "Resume switcher"}
				>
					<FileTextIcon data-icon="inline-start" className="max-[359px]:hidden" />
					<span dir="auto" className="truncate">
						{title ?? "Resume switcher"}
					</span>
					<ChevronDownIcon data-icon="inline-end" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] w-64"
				onCloseAutoFocus={(event) => {
					const type = uiStore.getState().overlay?.type;
					if (renaming.current || type === "delete") event.preventDefault();
					if (renaming.current) document.getElementById("resume-title")?.focus();
					renaming.current = false;
				}}
			>
				{open && <ResumeList activeId={id} onOpenResume={onOpenResume} />}
				<DropdownMenuGroup>
					<DropdownMenuItem
						onSelect={() => {
							void editorStore
								.getState()
								.createResume()
								.then((resume) => onOpenResume(resume.id))
								.catch(onError);
						}}
					>
						<PlusIcon />
						New blank
					</DropdownMenuItem>
					{id && (
						<>
							<DropdownMenuItem
								onSelect={() => {
									void editorStore
										.getState()
										.duplicateResume(id)
										.then((resume) => onOpenResume(resume.id))
										.catch(onError);
								}}
							>
								<CopyIcon />
								Duplicate &amp; tailor
							</DropdownMenuItem>
							<DropdownMenuItem
								onSelect={() => {
									renaming.current = true;
									uiStore.getState().editResumeTitle({ resumeId: id, triggerId });
								}}
							>
								<PencilIcon />
								Rename
							</DropdownMenuItem>
							<DropdownMenuItem
								variant="destructive"
								onSelect={() =>
									openDialog({ type: "delete", triggerId, resumeId: id, title: title ?? "" })
								}
							>
								<Trash2Icon />
								Delete
							</DropdownMenuItem>
						</>
					)}
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function HistoryControls({ disabled }: { disabled: boolean }) {
	const canUndo = useStore(editorStore.temporal, (state) => state.pastStates.length > 0);
	const canRedo = useStore(editorStore.temporal, (state) => state.futureStates.length > 0);
	return (
		<div className="flex items-center gap-0.5" role="group" aria-label="Edit history">
			<Tooltip>
				<TooltipTrigger asChild>
					<span className="inline-flex">
						<Button
							variant="ghost"
							size="icon"
							disabled={disabled || !canUndo}
							aria-label="Undo"
							aria-keyshortcuts="Control+Z Meta+Z"
							onClick={() => editorStore.getState().undo()}
						>
							<Undo2Icon />
						</Button>
					</span>
				</TooltipTrigger>
				<TooltipContent>Undo · Ctrl/⌘ Z</TooltipContent>
			</Tooltip>
			<Tooltip>
				<TooltipTrigger asChild>
					<span className="inline-flex">
						<Button
							variant="ghost"
							size="icon"
							disabled={disabled || !canRedo}
							aria-label="Redo"
							aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z"
							onClick={() => editorStore.getState().redo()}
						>
							<Redo2Icon />
						</Button>
					</span>
				</TooltipTrigger>
				<TooltipContent>Redo · Ctrl Y / ⌘ ⇧ Z</TooltipContent>
			</Tooltip>
		</div>
	);
}

function SaveStatus() {
	const status = useStore(editorStore, (state) => state.saveStatus);
	return (
		<span
			className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
			role="status"
		>
			{status === "saved" && (
				<>
					<CheckIcon className="size-3.5" />
					<span className="sr-only min-[390px]:not-sr-only">Saved locally</span>
				</>
			)}
			{status === "saving" && "Saving…"}
			{status === "error" && (
				<>
					<CircleAlertIcon className="size-3.5 text-danger" />
					<span className="sr-only min-[390px]:not-sr-only">Unsaved changes</span>
				</>
			)}
		</span>
	);
}

export const WorkspaceToolbar = memo(function WorkspaceToolbar({
	onError,
	openDialog,
	onOpenResume,
	print,
	canPrint,
}: ToolbarActions & {
	print: () => void;
	canPrint: boolean;
}) {
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	return (
		<header className="workspace-toolbar border-b bg-surface" data-print-hide="true">
			<div className="workspace-toolbar-inner grid gap-x-4 gap-y-2 lg:flex lg:flex-wrap lg:items-center lg:justify-between">
				<div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3 lg:min-w-[min(100%,20rem)] lg:flex-1">
					<Button asChild variant="ghost" className="shrink-0 pointer-coarse:min-h-11">
						<LibraryLink>
							<ArrowLeftIcon data-icon="inline-start" />
							<span className="sr-only min-[360px]:not-sr-only">Library</span>
						</LibraryLink>
					</Button>
					<ResumeSwitcher
						disabled={busy}
						onError={onError}
						openDialog={openDialog}
						onOpenResume={onOpenResume}
					/>
					<SaveStatus />
				</div>
				<div className="workspace-toolbar-actions flex min-w-0 flex-wrap items-center gap-x-0.5 gap-y-1.5 min-[360px]:gap-x-1 md:gap-x-2">
					<HistoryControls disabled={busy} />
					<AtsPanel disabled={busy} />
					<LayoutControls disabled={busy} />
					<BackupMenu
						compact
						disabled={busy}
						includeCurrent={canPrint}
						onError={onError}
						openDialog={openDialog}
					/>
					<ThemeMenu onError={onError} />
					<ExportMenu disabled={busy} canPrint={canPrint} print={print} onError={onError} />
				</div>
			</div>
		</header>
	);
});
