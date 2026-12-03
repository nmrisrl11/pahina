import { useLiveQuery } from "dexie-react-hooks";
import {
	CheckIcon,
	ChevronDownIcon,
	CircleAlertIcon,
	CopyIcon,
	DatabaseBackupIcon,
	DownloadIcon,
	FilePlus2Icon,
	FileTextIcon,
	PencilIcon,
	PlusIcon,
	Redo2Icon,
	Trash2Icon,
	Undo2Icon,
	UploadIcon,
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
import { LayoutControls } from "@/features/settings/layout-controls";
import { ThemeMenu } from "@/features/settings/theme-menu";
import { ExportMenu } from "@/features/workspace/export-menu";
import { exportActiveResume, exportWorkspace } from "@/features/workspace/workspace-commands";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

type OnError = (error: unknown) => void;
type OpenDialog = (type: "delete" | "import", triggerId: string, resumeId?: string) => void;

function ResumeList({ activeId, onError }: { activeId?: string; onError: OnError }) {
	const resumes = useLiveQuery(() => resumeRepository.listSummaries());
	if (!resumes?.length) return null;

	return (
		<>
			<DropdownMenuLabel>Local resumes</DropdownMenuLabel>
			<DropdownMenuRadioGroup
				value={activeId}
				onValueChange={(id) => {
					void editorStore.getState().openResume(id).catch(onError);
				}}
			>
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
}: {
	disabled: boolean;
	onError: OnError;
	openDialog: OpenDialog;
}) {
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
					className="max-w-full min-w-0 shrink sm:max-w-54"
					aria-label={title ? `Resume switcher: ${title}` : "Resume switcher"}
				>
					<FileTextIcon data-icon="inline-start" />
					<span className="truncate">{title ?? "Resume switcher"}</span>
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
				{open && <ResumeList activeId={id} onError={onError} />}
				<DropdownMenuGroup>
					<DropdownMenuItem
						onSelect={() => {
							void editorStore.getState().createResume().catch(onError);
						}}
					>
						<PlusIcon />
						New blank
					</DropdownMenuItem>
					{id && (
						<>
							<DropdownMenuItem
								onSelect={() => {
									void editorStore.getState().duplicateResume(id).catch(onError);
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
								onSelect={() => openDialog("delete", triggerId, id)}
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

function BackupMenu({
	disabled,
	onError,
	openDialog,
}: {
	disabled: boolean;
	onError: OnError;
	openDialog: OpenDialog;
}) {
	const hasResume = useStore(editorStore, (state) => state.metadata !== null);
	const open = useStore(uiStore, (state) => state.overlay?.type === "backup");
	const triggerId = "workspace-backup";

	return (
		<DropdownMenu
			open={open}
			onOpenChange={(next) => {
				const { overlay, setOverlay } = uiStore.getState();
				if (next || overlay?.type === "backup") setOverlay(next ? { type: "backup" } : null);
			}}
		>
			<DropdownMenuTrigger asChild>
				<Button id={triggerId} variant="ghost" size="sm" disabled={disabled}>
					<DatabaseBackupIcon data-icon="inline-start" />
					Backup
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				onCloseAutoFocus={(event) => {
					if (uiStore.getState().overlay?.type === "import") event.preventDefault();
				}}
			>
				<DropdownMenuGroup>
					<DropdownMenuItem
						disabled={!hasResume}
						onSelect={() => {
							try {
								exportActiveResume();
							} catch (error) {
								onError(error);
							}
						}}
					>
						<DownloadIcon />
						Export JSON
					</DropdownMenuItem>
					<DropdownMenuItem
						onSelect={() => {
							void exportWorkspace().catch(onError);
						}}
					>
						<FilePlus2Icon />
						Export all
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => openDialog("import", triggerId)}>
						<UploadIcon />
						Import JSON
					</DropdownMenuItem>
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
					<span>
						Saved<span className="sr-only min-[390px]:not-sr-only"> locally</span>
					</span>
				</>
			)}
			{status === "saving" && "Saving…"}
			{status === "error" && (
				<>
					<CircleAlertIcon className="size-3.5 text-danger" />
					Unsaved changes
				</>
			)}
		</span>
	);
}

export const WorkspaceToolbar = memo(function WorkspaceToolbar({
	onError,
	openDialog,
	print,
	canPrint,
}: {
	onError: OnError;
	openDialog: OpenDialog;
	print: () => void;
	canPrint: boolean;
}) {
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	return (
		<header className="workspace-toolbar border-b bg-surface" data-print-hide="true">
			<div className="workspace-toolbar-inner grid gap-x-4 gap-y-2 lg:flex lg:items-center lg:justify-between">
				<div className="flex min-w-0 items-center gap-2 sm:gap-3">
					<div className="flex shrink-0 items-center gap-0.5">
						<svg
							viewBox="0 0 64 64"
							className="size-8"
							aria-hidden="true"
							focusable="false"
							fill="currentColor"
						>
							<path
								d="M18 30L31 23V43.5C31 44.6 30.4 45.6 29.4 46.1L19.8 51.2C18.8 51.7 18 51 18 49.9V30Z"
								className="fill-zinc-400 dark:fill-zinc-500"
							/>
							<path d="M18 17.5C18 15.6 19.5 14 21.5 14H41.5C45.6 14 48.5 17 48.5 21.2C48.5 25.4 45.6 28.4 41.5 28.4H29.5L18 34.6V17.5Z" />
							<circle cx="43.5" cy="45.5" r="4" />
						</svg>
						<h1 className="font-display text-2xl leading-none" translate="no">
							Pahina
						</h1>
					</div>
					<ResumeSwitcher disabled={busy} onError={onError} openDialog={openDialog} />
					<SaveStatus />
				</div>
				<div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1.5 md:gap-x-2">
					<HistoryControls disabled={busy} />
					<AtsPanel disabled={busy} />
					<LayoutControls disabled={busy} />
					<BackupMenu disabled={busy} onError={onError} openDialog={openDialog} />
					<ThemeMenu onError={onError} />
					<ExportMenu disabled={busy} canPrint={canPrint} print={print} onError={onError} />
				</div>
			</div>
		</header>
	);
});
