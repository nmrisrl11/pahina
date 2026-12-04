import { useLiveQuery } from "dexie-react-hooks";
import {
	ArrowDownUpIcon,
	ChevronDownIcon,
	CopyIcon,
	EllipsisIcon,
	FileTextIcon,
	PencilIcon,
	PlusIcon,
	SearchIcon,
	Trash2Icon,
} from "lucide-react";
import {
	memo,
	useCallback,
	useDeferredValue,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
import { Link, useLoaderData, useLocation, useNavigate, useOutletContext } from "react-router";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { resumeRepository, type ResumeSummary } from "@/db/repositories/resume-repository";
import { ThemeMenu } from "@/features/settings/theme-menu";
import { BackupMenu, WorkspaceBrand } from "@/features/workspace/workspace-controls";
import type { loadLibrary } from "@/features/workspace/workspace-loaders";
import {
	resumePath,
	resumeRowId,
	type WorkspaceContext,
} from "@/features/workspace/workspace-navigation";
import { EmptyWorkspace } from "@/features/workspace/workspace-states";
import { displayResumeTitle } from "@/lib/resume-text";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const editedDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const titleOrder = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
const searchId = "library-search";

function searchableTitle(value: string) {
	return value.normalize("NFC").toLowerCase();
}

type RowProps = Pick<WorkspaceContext, "openDialog"> & {
	resume: ResumeSummary;
	busy: boolean;
	fallbackId: string;
	onDuplicate: (id: string) => void;
};

const ResumeRow = memo(function ResumeRow({
	resume,
	busy,
	fallbackId,
	openDialog,
	onDuplicate,
}: RowProps) {
	const { id, updatedAt, isSample } = resume;
	const title = displayResumeTitle(resume.title);
	const date = new Date(updatedAt);
	const triggerId = `${resumeRowId(id)}-actions`;
	return (
		<li className="flex min-w-0 items-center gap-2 px-1 py-2 sm:gap-4">
			<Link
				id={resumeRowId(id)}
				to={resumePath(id)}
				title={`Open ${title}`}
				aria-disabled={busy}
				onClick={(event) => {
					if (busy) event.preventDefault();
				}}
				className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
			>
				<span
					className="grid size-10 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"
					aria-hidden="true"
				>
					<FileTextIcon className="size-4" />
				</span>
				<span className="min-w-0">
					<span dir="auto" title={title} className="line-clamp-2 text-sm font-medium wrap-anywhere">
						{title}
					</span>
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
					className="w-max"
					onCloseAutoFocus={(event) => {
						const overlay = uiStore.getState().overlay;
						if (overlay?.type === "rename" || overlay?.type === "delete") event.preventDefault();
					}}
				>
					<DropdownMenuGroup>
						<DropdownMenuItem
							onSelect={() =>
								openDialog({
									type: "rename",
									resumeId: id,
									title: resume.title,
									triggerId,
									fallbackId: searchId,
								})
							}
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
});

const ResumeRows = memo(function ResumeRows({
	resumes,
	...actions
}: Omit<RowProps, "resume" | "fallbackId"> & {
	resumes: ResumeSummary[];
}) {
	return (
		<ul className="divide-y border-y" aria-label="Saved resumes">
			{resumes.map((resume, index) => {
				const fallback = resumes[index + 1] ?? resumes[index - 1];
				return (
					<ResumeRow
						key={resume.id}
						resume={resume}
						fallbackId={fallback ? resumeRowId(fallback.id) : "library-heading"}
						{...actions}
					/>
				);
			})}
		</ul>
	);
});

export function ResumeLibrary() {
	const initialResumes = useLoaderData<typeof loadLibrary>();
	const resumes = useLiveQuery(resumeRepository.listSummaries) ?? initialResumes;
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const query = useStore(uiStore, (state) => state.libraryQuery);
	const sort = useStore(uiStore, (state) => state.librarySort);
	const rowLimit = useStore(uiStore, (state) => state.libraryRowLimit);
	const searchInput = useRef<HTMLInputElement>(null);
	const currentSearch = searchableTitle(query.trim());
	const search = useDeferredValue(currentSearch);
	const searchSettled = currentSearch === search;
	const sortLabel = sort === "title" ? "Title A–Z" : "Last edited";
	const ordered = useMemo(
		() =>
			sort === "title"
				? [...resumes].sort((a, b) =>
						titleOrder.compare(displayResumeTitle(a.title), displayResumeTitle(b.title)),
					)
				: resumes,
		[resumes, sort],
	);
	const matches = useMemo(
		() =>
			search
				? ordered.filter(({ title }) => searchableTitle(displayResumeTitle(title)).includes(search))
				: ordered,
		[ordered, search],
	);
	const visible = useMemo(
		() => (matches.length > rowLimit ? matches.slice(0, rowLimit) : matches),
		[matches, rowLimit],
	);
	const nextMatch = matches[rowLimit];
	const { openDialog, onError, focusLibrary } = useOutletContext<WorkspaceContext>();
	const { key } = useLocation();
	const navigate = useNavigate();
	const focused = useRef(false);
	const nextRowFocus = useRef<string | undefined>(undefined);

	useLayoutEffect(() => {
		const { hash, pathname, search } = window.location;
		// The hash router treats a bare root as the index. Keep its history state for Back.
		if (hash === "#/") window.history.replaceState(window.history.state, "", pathname + search);
	}, [key]);

	useLayoutEffect(() => {
		if (nextRowFocus.current) {
			document.getElementById(nextRowFocus.current)?.focus();
			nextRowFocus.current = undefined;
		}
	}, [visible]);

	useEffect(() => {
		if (!focused.current) {
			focused.current = true;
			focusLibrary();
		}
	}, [focusLibrary]);

	const openCreated = useCallback(
		(resume: { id: string } | null) => {
			if (resume) void navigate(resumePath(resume.id));
		},
		[navigate],
	);
	const duplicate = useCallback(
		(id: string) => {
			void editorStore.getState().duplicateResume(id).then(openCreated).catch(onError);
		},
		[onError, openCreated],
	);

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
					{resumes.length > 0 && (
						<Button
							type="button"
							className="min-h-11 rounded-md px-3.5"
							disabled={busy}
							onClick={createBlank}
						>
							<PlusIcon data-icon="inline-start" /> New blank
						</Button>
					)}
				</div>
				{resumes.length === 0 && (
					<EmptyWorkspace
						onCreateBlank={createBlank}
						onCreateSample={() => {
							void editorStore.getState().createSampleResume().then(openCreated).catch(onError);
						}}
					/>
				)}
				{resumes.length > 0 && (
					<div className="flex min-w-0 items-center gap-2">
						<Field className="min-w-0 flex-1 sm:max-w-xs">
							<FieldLabel htmlFor={searchId} className="sr-only">
								Search resumes
							</FieldLabel>
							<div className="relative">
								<SearchIcon
									aria-hidden="true"
									className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
								/>
								<Input
									id={searchId}
									ref={searchInput}
									type="search"
									placeholder="Search resumes"
									autoComplete="off"
									className="ps-9 pointer-coarse:min-h-11"
									value={query}
									onChange={(event) => uiStore.getState().setLibraryQuery(event.target.value)}
								/>
							</div>
						</Field>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									type="button"
									variant="ghost"
									className="pointer-coarse:min-h-11"
									aria-label={`Sort resumes, ${sortLabel}`}
								>
									<ArrowDownUpIcon data-icon="inline-start" />
									{sortLabel}
									<ChevronDownIcon
										data-icon="inline-end"
										className="size-3.5 text-muted-foreground"
									/>
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuRadioGroup value={sort}>
									<DropdownMenuRadioItem
										value="edited"
										onSelect={() => uiStore.getState().setLibrarySort("edited")}
									>
										Last edited
									</DropdownMenuRadioItem>
									<DropdownMenuRadioItem
										value="title"
										onSelect={() => uiStore.getState().setLibrarySort("title")}
									>
										Title A–Z
									</DropdownMenuRadioItem>
								</DropdownMenuRadioGroup>
							</DropdownMenuContent>
						</DropdownMenu>
					</div>
				)}
				<p role="status" className="sr-only">
					{searchSettled &&
						search &&
						resumes.length > 0 &&
						(matches.length === 1
							? "1 matching resume"
							: `${matches.length.toLocaleString()} matching resumes`)}
				</p>
				{resumes.length > 0 && matches.length === 0 && searchSettled && (
					<Empty className="flex-none border bg-surface py-10 sm:py-14">
						<EmptyMedia variant="icon" aria-hidden="true">
							<SearchIcon />
						</EmptyMedia>
						<EmptyHeader>
							<h2 className="text-sm font-medium">No matching resumes</h2>
							<EmptyDescription>Try a different title.</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							<Button
								type="button"
								variant="supporting"
								className="page-state-action"
								onClick={() => {
									uiStore.getState().setLibraryQuery("");
									searchInput.current?.focus();
								}}
							>
								Clear search
							</Button>
						</EmptyContent>
					</Empty>
				)}
				{matches.length > 0 && (
					<ResumeRows
						resumes={visible}
						busy={busy}
						openDialog={openDialog}
						onDuplicate={duplicate}
					/>
				)}
				{nextMatch && (
					<Button
						type="button"
						variant="supporting"
						className="self-center pointer-coarse:min-h-11"
						onClick={() => {
							nextRowFocus.current = resumeRowId(nextMatch.id);
							uiStore.getState().showMoreLibraryRows();
						}}
					>
						Show more resumes
					</Button>
				)}
			</main>
		</>
	);
}
