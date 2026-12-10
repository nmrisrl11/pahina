import { useLiveQuery } from "dexie-react-hooks";
import {
	ArrowLeftIcon,
	CheckIcon,
	ChevronDownIcon,
	CircleAlertIcon,
	Clock3Icon,
	CopyIcon,
	FileTextIcon,
	HistoryIcon,
	PencilIcon,
	PlusIcon,
	Redo2Icon,
	Trash2Icon,
	Undo2Icon,
} from "lucide-react";
import { lazy, memo, Suspense, useRef } from "react";
import { useNavigate } from "react-router";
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
import { loadAppFeature } from "@/lib/load-app-feature";
import { displayResumeTitle } from "@/lib/resume-text";
import { cn } from "@/lib/utils";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

type ToolbarActions = Pick<WorkspaceContext, "onError" | "openDialog"> & {
	onOpenResume: (id: string) => void;
	onOpenCoverLetter: () => void;
};
const switcherResumeLimit = 60;
const ResumeSnapshots = lazy(() =>
	loadAppFeature(async () => {
		const { ResumeSnapshots } = await import("@/features/workspace/resume-snapshots");
		return { default: ResumeSnapshots };
	}),
);

const readSwitcherSummaries = () => resumeRepository.listSummaries().catch(() => []);

function ResumeList({
	activeId,
	activeTitle,
	onOpenResume,
}: {
	activeId?: string;
	activeTitle: string | null;
	onOpenResume: (id: string) => void;
}) {
	const navigate = useNavigate();
	const resumes = useLiveQuery(readSwitcherSummaries);
	const recent: { id: string; title: string }[] = resumes?.slice(0, switcherResumeLimit) ?? [];
	if (activeId && !recent.some(({ id }) => id === activeId)) {
		const active = resumes
			? resumes.find(({ id }) => id === activeId)
			: { id: activeId, title: activeTitle ?? "" };
		if (active) recent.push(active);
	}
	if (!recent.length) return null;
	const hasMore = (resumes?.length ?? 0) > recent.length;

	return (
		<>
			<DropdownMenuLabel>{hasMore ? "Recent resumes" : "Local resumes"}</DropdownMenuLabel>
			<DropdownMenuRadioGroup value={activeId} onValueChange={onOpenResume}>
				{recent.map(({ id, title }) => (
					<DropdownMenuRadioItem key={id} value={id}>
						<FileTextIcon />
						<span className="truncate">{displayResumeTitle(title)}</span>
					</DropdownMenuRadioItem>
				))}
			</DropdownMenuRadioGroup>
			{hasMore && (
				<DropdownMenuItem onSelect={() => void navigate("/")}>Browse all resumes</DropdownMenuItem>
			)}
			<DropdownMenuSeparator />
		</>
	);
}

function ResumeSwitcher({
	disabled,
	onError,
	openDialog,
	onOpenResume,
	onOpenCoverLetter,
}: ToolbarActions & { disabled: boolean }) {
	const id = useStore(editorStore, (state) => state.metadata?.id);
	const title = useStore(
		editorStore,
		(state) => state.draft && displayResumeTitle(state.draft.title),
	);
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
					variant="ghost"
					disabled={disabled}
					className="max-w-54 min-w-0 shrink justify-start gap-1 px-1.5 text-start pointer-coarse:min-h-11"
					aria-label={title ? `Resume switcher: ${title}` : "Resume switcher"}
				>
					<span dir="auto" className="truncate">
						{title ?? "Resume switcher"}
					</span>
					<ChevronDownIcon data-icon="inline-end" className="size-3.5 text-muted-foreground" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className="max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] w-64"
				onCloseAutoFocus={(event) => {
					const type = uiStore.getState().overlay?.type;
					if (renaming.current || type === "delete" || type === "snapshots") event.preventDefault();
					if (renaming.current) document.getElementById("resume-title")?.focus();
					renaming.current = false;
				}}
			>
				{open && <ResumeList activeId={id} activeTitle={title} onOpenResume={onOpenResume} />}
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
							<DropdownMenuItem onSelect={onOpenCoverLetter}>
								<FileTextIcon />
								Cover letter
							</DropdownMenuItem>
							<DropdownMenuItem
								onSelect={() => uiStore.getState().setOverlay({ type: "snapshots" })}
							>
								<HistoryIcon />
								Snapshots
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
	const labels = [
		{ state: "saved", Icon: CheckIcon, label: "Saved locally" },
		{ state: "saving", Icon: Clock3Icon, label: "Saving…" },
		{ state: "error", Icon: CircleAlertIcon, label: "Unsaved changes" },
	] as const;
	return (
		<span className="inline-grid shrink-0 text-xs text-muted-foreground" role="status">
			{labels.map(({ state, Icon, label }) => (
				<span
					key={state}
					aria-hidden={status !== state}
					className="col-start-1 row-start-1 flex items-center gap-1.5 aria-hidden:invisible"
				>
					<Icon
						className={cn(
							"size-3.5",
							state === "saved" && "text-pass",
							state === "error" && "text-danger",
						)}
					/>
					<span className="sr-only @min-[22rem]:not-sr-only">{label}</span>
				</span>
			))}
		</span>
	);
}

export const WorkspaceToolbar = memo(function WorkspaceToolbar({
	onError,
	openDialog,
	showNotice,
	onOpenResume,
	onOpenCoverLetter,
	print,
	canPrint,
}: ToolbarActions &
	Pick<WorkspaceContext, "showNotice"> & {
		print: () => void;
		canPrint: boolean;
	}) {
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const resumeId = useStore(editorStore, (state) => state.metadata?.id);
	const snapshotsOpen = useStore(uiStore, (state) => state.overlay?.type === "snapshots");
	return (
		<header className="workspace-toolbar border-b bg-surface" data-print-hide="true">
			<div className="workspace-toolbar-inner grid gap-x-4 gap-y-2 lg:flex lg:flex-wrap lg:items-center lg:justify-between">
				<div className="@container flex min-w-0 items-center gap-1 sm:gap-3 lg:min-w-[min(100%,20rem)] lg:flex-1">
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
						onOpenCoverLetter={onOpenCoverLetter}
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
						showNotice={showNotice}
					/>
					<ThemeMenu onError={onError} />
					<ExportMenu
						disabled={busy}
						canPrint={canPrint}
						print={print}
						onError={onError}
						showNotice={showNotice}
					/>
				</div>
			</div>
			{canPrint && resumeId && snapshotsOpen && (
				<Suspense fallback={null}>
					<ResumeSnapshots key={resumeId} resumeId={resumeId} showNotice={showNotice} />
				</Suspense>
			)}
		</header>
	);
});
