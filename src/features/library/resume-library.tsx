import { useLiveQuery } from "dexie-react-hooks";
import {
	CopyIcon,
	EllipsisIcon,
	FileTextIcon,
	PencilIcon,
	PlusIcon,
	Trash2Icon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { resumeRepository, type ResumeSummary } from "@/db/repositories/resume-repository";
import { ThemeMenu } from "@/features/settings/theme-menu";
import { BackupMenu, WorkspaceBrand } from "@/features/workspace/workspace-controls";
import {
	resumePath,
	resumeRowId,
	type WorkspaceContext,
} from "@/features/workspace/workspace-navigation";
import { EmptyWorkspace } from "@/features/workspace/workspace-states";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const editedDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

type RowProps = Pick<WorkspaceContext, "openDialog"> & {
	resume: ResumeSummary;
	busy: boolean;
	fallbackId: string;
	onDuplicate: (id: string) => void;
};

function ResumeRow({ resume, busy, fallbackId, openDialog, onDuplicate }: RowProps) {
	const { id, title, updatedAt, isSample } = resume;
	const date = new Date(updatedAt);
	const triggerId = `${resumeRowId(id)}-actions`;
	return (
		<li className="flex min-w-0 items-center gap-2 px-1 py-2 sm:gap-4">
			<Link
				id={resumeRowId(id)}
				to={resumePath(id)}
				aria-disabled={busy}
				onClick={(event) => {
					if (busy) event.preventDefault();
				}}
				className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
			>
				<span
					className="grid size-10 shrink-0 place-items-center rounded-md border bg-surface text-muted-foreground"
					aria-hidden="true"
				>
					<FileTextIcon className="size-4" />
				</span>
				<span className="min-w-0">
					<span className="block text-sm font-medium wrap-anywhere">{title}</span>
					{(isSample || !Number.isNaN(date.getTime())) && (
						<span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
							{isSample && (
								<span className="rounded-sm bg-surface-subtle px-1.5 py-0.5">Sample</span>
							)}
							{!Number.isNaN(date.getTime()) && (
								<time dateTime={date.toISOString()}>
									<span className="sr-only">Last edited </span>
									{editedDate.format(date)}
								</time>
							)}
						</span>
					)}
				</span>
			</Link>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						id={triggerId}
						type="button"
						variant="ghost"
						size="icon"
						className="pointer-coarse:size-11"
						disabled={busy}
						aria-label={`Actions for ${title}`}
					>
						<EllipsisIcon />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="end"
					onCloseAutoFocus={(event) => {
						const overlay = uiStore.getState().overlay;
						if (overlay?.type === "rename" || overlay?.type === "delete") event.preventDefault();
					}}
				>
					<DropdownMenuGroup>
						<DropdownMenuItem
							onSelect={() => openDialog({ type: "rename", resumeId: id, title, triggerId })}
						>
							<PencilIcon /> Rename
						</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => onDuplicate(id)}>
							<CopyIcon /> Duplicate &amp; tailor
						</DropdownMenuItem>
					</DropdownMenuGroup>
					<DropdownMenuSeparator />
					<DropdownMenuGroup>
						<DropdownMenuItem
							variant="destructive"
							onSelect={() =>
								openDialog({ type: "delete", resumeId: id, title, triggerId, fallbackId })
							}
						>
							<Trash2Icon /> Delete
						</DropdownMenuItem>
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
		</li>
	);
}

export function ResumeLibrary() {
	const resumes = useLiveQuery(() => resumeRepository.listSummaries());
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const { openDialog, onError, focusLibrary } = useOutletContext<WorkspaceContext>();
	const { key } = useLocation();
	const navigate = useNavigate();
	const focused = useRef(false);

	useLayoutEffect(() => {
		const { hash, pathname, search } = window.location;
		// The hash router treats a bare root as the index. Keep its history state for Back.
		if (hash === "#/") window.history.replaceState(window.history.state, "", pathname + search);
	}, [key]);

	useEffect(() => {
		if (resumes && !focused.current) {
			focused.current = true;
			focusLibrary();
		}
	}, [resumes, focusLibrary]);

	function openCreated(resume: { id: string } | null) {
		if (resume) void navigate(resumePath(resume.id));
	}

	function createBlank() {
		void editorStore.getState().createResume().then(openCreated).catch(onError);
	}

	return (
		<>
			<header className="workspace-toolbar border-b bg-surface" data-print-hide="true">
				<div className="workspace-toolbar-inner mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2">
					<WorkspaceBrand />
					<div className="flex items-center gap-1">
						<BackupMenu disabled={busy} onError={onError} openDialog={openDialog} />
						<ThemeMenu onError={onError} />
					</div>
				</div>
			</header>
			<main
				id="workspace-main"
				tabIndex={-1}
				className="resume-library mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6"
				data-print-hide="true"
			>
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h1
						id="library-heading"
						tabIndex={-1}
						className="font-display text-4xl leading-none tracking-tight sm:text-5xl"
					>
						Library
					</h1>
					{Boolean(resumes?.length) && (
						<Button
							type="button"
							className="page-state-action"
							disabled={busy}
							onClick={createBlank}
						>
							<PlusIcon data-icon="inline-start" /> New blank
						</Button>
					)}
				</div>
				{!resumes && (
					<p role="status" className="text-sm text-muted-foreground">
						Loading resumes…
					</p>
				)}
				{resumes?.length === 0 && (
					<EmptyWorkspace
						onCreateBlank={createBlank}
						onCreateSample={() => {
							void editorStore.getState().createSampleResume().then(openCreated).catch(onError);
						}}
					/>
				)}
				{Boolean(resumes?.length) && (
					<ul className="divide-y border-y" aria-label="Saved resumes">
						{resumes?.map((resume, index) => {
							const fallback = resumes[index + 1] ?? resumes[index - 1];
							return (
								<ResumeRow
									key={resume.id}
									resume={resume}
									busy={busy}
									fallbackId={fallback ? resumeRowId(fallback.id) : "library-heading"}
									openDialog={openDialog}
									onDuplicate={(id) => {
										void editorStore
											.getState()
											.duplicateResume(id)
											.then(openCreated)
											.catch(onError);
									}}
								/>
							);
						})}
					</ul>
				)}
			</main>
		</>
	);
}
