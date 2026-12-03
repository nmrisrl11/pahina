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
	PrinterIcon,
	Redo2Icon,
	ShieldCheckIcon,
	Trash2Icon,
	Undo2Icon,
	UploadIcon,
} from "lucide-react";
import { memo, useDeferredValue, useMemo } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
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
import {
	Popover,
	PopoverContent,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { LayoutControls } from "@/features/settings/layout-controls";
import { ThemeMenu } from "@/features/settings/theme-menu";
import { exportActiveResume, exportWorkspace } from "@/features/workspace/workspace-commands";
import { checkAts } from "@/lib/ats-checker";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

type OnError = (error: unknown) => void;
type OpenDialog = (
	type: "rename" | "delete" | "import",
	triggerId: string,
	resumeId?: string,
) => void;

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
					if (type === "rename" || type === "delete") event.preventDefault();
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
							<DropdownMenuItem onSelect={() => openDialog("rename", triggerId, id)}>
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

function AtsSummary({ disabled }: { disabled: boolean }) {
	const content = useStore(
		editorStore,
		useShallow(({ draft }) => {
			if (!draft) return null;
			const { basics, summary, experience, projects, customSections, sectionOrder } = draft;
			return { basics, summary, experience, projects, customSections, sectionOrder };
		}),
	);
	const deferredDraft = useDeferredValue(content);
	const pageEstimate = useStore(uiStore, (state) => state.pageEstimate);
	const notes = useMemo(
		() =>
			deferredDraft
				? checkAts(deferredDraft, pageEstimate ?? undefined).filter(
						({ severity }) => severity !== "pass",
					)
				: [],
		[deferredDraft, pageEstimate],
	);
	const open = useStore(uiStore, (state) => state.overlay?.type === "ats");

	return (
		<Popover
			open={open}
			onOpenChange={(next) => uiStore.getState().setOverlay(next ? { type: "ats" } : null)}
		>
			<PopoverTrigger asChild>
				<Button
					variant="outline"
					size="sm"
					disabled={disabled || !content}
					className="rounded-full"
					aria-label={`ATS Check, ${notes.length} notes`}
				>
					<ShieldCheckIcon
						data-icon="inline-start"
						className={
							notes.some(({ severity }) => severity === "warning") ? "text-warn" : "text-pass"
						}
					/>
					<span>
						ATS
						<span className="hidden sm:inline">
							{content
								? notes.length
									? ` · ${notes.length} ${notes.length === 1 ? "note" : "notes"}`
									: " · All clear"
								: ""}
						</span>
					</span>
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="end"
				aria-label="ATS Check"
				className="max-h-[min(20rem,var(--radix-popover-content-available-height))] w-64 overflow-y-auto"
			>
				<PopoverHeader>
					<PopoverTitle>ATS Check</PopoverTitle>
				</PopoverHeader>
				{notes.length ? (
					<ul className="flex flex-col gap-2 text-xs text-muted-foreground">
						{notes.map(({ check, message, severity, target }) => (
							<li
								key={[check, target?.sectionId, target?.entryId, target?.itemId].join(":")}
								className="flex items-start gap-2"
							>
								<span className="font-medium text-foreground">
									{severity === "warning" ? "Warning" : "Note"}
								</span>
								{message}
							</li>
						))}
					</ul>
				) : (
					<p className="text-xs text-muted-foreground">All clear.</p>
				)}
			</PopoverContent>
		</Popover>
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
						<img src="/brand/pahina-symbol-light.svg" alt="" className="size-8 dark:hidden" />
						<img src="/brand/pahina-symbol-dark.svg" alt="" className="hidden size-8 dark:block" />
						<span className="font-display text-2xl leading-none">Pahina</span>
					</div>
					<ResumeSwitcher disabled={busy} onError={onError} openDialog={openDialog} />
					<SaveStatus />
				</div>
				<div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1.5 md:gap-x-2">
					<HistoryControls disabled={busy} />
					<AtsSummary disabled={busy} />
					<LayoutControls disabled={busy} />
					<BackupMenu disabled={busy} onError={onError} openDialog={openDialog} />
					<ThemeMenu onError={onError} />
					<Button
						size="sm"
						disabled={busy || !canPrint}
						onClick={print}
						className="ml-auto disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
					>
						<PrinterIcon data-icon="inline-start" />
						Export PDF
					</Button>
				</div>
			</div>
		</header>
	);
});
