import { useLiveQuery } from "dexie-react-hooks";
import {
	ArrowDownUpIcon,
	CheckIcon,
	ChevronDownIcon,
	CopyIcon,
	EllipsisIcon,
	FileTextIcon,
	MinusIcon,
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
	useState,
	type ReactNode,
} from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router";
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
import { downloadSelectedId, LibrarySelectionBar } from "@/features/library/library-selection-bar";
import { ThemeMenu } from "@/features/settings/theme-menu";
import { BackupMenu, WorkspaceBrand } from "@/features/workspace/workspace-controls";
import { WorkspaceStorageError } from "@/features/workspace/workspace-loaders";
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
const selectionId = "library-selection";
const deleteSelectedId = "library-delete-selected";
const transferId = "library-transfer-resumes";
const emptyResumes: readonly ResumeSummary[] = [];
const emptySelection: ReadonlySet<string> = new Set();

async function readLibrarySummaries() {
	try {
		return await resumeRepository.listSummaries();
	} catch (cause) {
		throw new WorkspaceStorageError(cause);
	}
}

function searchableTitle(value: string) {
	return value.normalize("NFC").toLowerCase();
}

function LibraryCheckbox({
	id,
	label,
	checked,
	mixed = false,
	disabled,
	onChange,
	children,
}: {
	id: string;
	label: string;
	checked: boolean;
	mixed?: boolean;
	disabled: boolean;
	onChange: (checked: boolean) => void;
	children?: ReactNode;
}) {
	const setMixed = useCallback(
		(input: HTMLInputElement | null) => {
			if (input) input.indeterminate = mixed;
		},
		[mixed],
	);
	return (
		<label htmlFor={id} className="library-checkbox">
			<span className="grid size-9 shrink-0 place-items-center pointer-coarse:size-11">
				<input
					ref={setMixed}
					id={id}
					type="checkbox"
					aria-label={label}
					checked={checked}
					disabled={disabled}
					onChange={(event) => onChange(event.target.checked)}
					className="library-checkbox-input"
				/>
				<CheckIcon aria-hidden="true" className="library-checkbox-check" />
				{mixed && <MinusIcon aria-hidden="true" className="library-checkbox-minus" />}
			</span>
			{children}
		</label>
	);
}

type RowProps = Pick<WorkspaceContext, "openDialog"> & {
	resume: ResumeSummary;
	busy: boolean;
	fallbackId: string;
	onDuplicate: (id: string) => void;
	onSelect: (id: string, checked: boolean) => void;
	selectionDisabled: boolean;
	selected: boolean;
};

const ResumeRow = memo(function ResumeRow({
	resume,
	busy,
	fallbackId,
	openDialog,
	onDuplicate,
	onSelect,
	selectionDisabled,
	selected,
}: RowProps) {
	const { id, updatedAt, isSample } = resume;
	const title = displayResumeTitle(resume.title);
	const date = new Date(updatedAt);
	const rowId = resumeRowId(id);
	const triggerId = `${rowId}-actions`;
	return (
		<li
			data-selected={selected || undefined}
			className="library-resume-row flex min-w-0 items-center px-2 sm:px-3"
		>
			<Link
				id={rowId}
				to={resumePath(id)}
				aria-disabled={busy}
				onClick={(event) => {
					if (busy) event.preventDefault();
				}}
				className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-3 pe-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:gap-3"
			>
				<span
					className="library-row-document grid size-9 shrink-0 place-items-center rounded-md border bg-surface text-muted-foreground"
					aria-hidden="true"
				>
					<FileTextIcon className="size-4" />
				</span>
				<span className="min-w-0">
					<span dir="auto" title={title} className="line-clamp-2 text-sm font-medium wrap-anywhere">
						{title}
					</span>
					<span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
						{isSample && <span>Sample</span>}
						{!Number.isNaN(date.getTime()) && (
							<time className="font-mono" dateTime={date.toISOString()}>
								<span className="sr-only">Last edited </span>
								{editedDate.format(date)}
							</time>
						)}
					</span>
				</span>
			</Link>
			<LibraryCheckbox
				id={`${rowId}-select`}
				label={`Select ${title}`}
				checked={selected}
				disabled={selectionDisabled}
				onChange={(checked) => onSelect(id, checked)}
			/>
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
	selectedIds,
	...actions
}: Omit<RowProps, "resume" | "fallbackId" | "selected"> & {
	resumes: readonly ResumeSummary[];
	selectedIds: ReadonlySet<string>;
}) {
	return (
		<ul className="divide-y border-y" aria-label="Saved resumes">
			{resumes.map((resume, index) => {
				const fallback = resumes[index + 1] ?? resumes[index - 1];
				return (
					<ResumeRow
						key={resume.id}
						resume={resume}
						selected={selectedIds.has(resume.id)}
						fallbackId={fallback ? resumeRowId(fallback.id) : "library-heading"}
						{...actions}
					/>
				);
			})}
		</ul>
	);
});

export function ResumeLibrary() {
	const summaries = useLiveQuery(readLibrarySummaries);
	const loading = summaries === undefined;
	const resumes = summaries ?? emptyResumes;
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const query = useStore(uiStore, (state) => state.libraryQuery);
	const sort = useStore(uiStore, (state) => state.librarySort);
	const rowLimit = useStore(uiStore, (state) => state.libraryRowLimit);
	const searchInput = useRef<HTMLInputElement>(null);
	const [selectedIds, setSelectedIds] = useState(emptySelection);
	const hasSelection = selectedIds.size > 0;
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
	const visibleCount = visible.length.toLocaleString();
	const selectLabel = nextMatch ? `Select ${visibleCount}` : "Select all";
	const summariesById = useMemo(
		() => (hasSelection ? new Map(resumes.map((resume) => [resume.id, resume])) : null),
		[hasSelection, resumes],
	);
	const selected = useMemo(
		() => [...selectedIds].flatMap((id) => summariesById?.get(id) ?? []),
		[selectedIds, summariesById],
	);
	const selectedShown = selected.length
		? visible.reduce((count, { id }) => count + Number(selectedIds.has(id)), 0)
		: 0;
	const allShownSelected = visible.length > 0 && selectedShown === visible.length;
	const selectionDisabled = busy || !searchSettled;
	const hiddenSelections = selected.length - selectedShown;
	const selectionCount = `${selected.length.toLocaleString()} selected`;
	const hiddenCount =
		hiddenSelections > 0 ? `${hiddenSelections.toLocaleString()} outside this view` : "";
	const { openDialog, onError, focusLibrary, showNotice, setSelectionToolbar } =
		useOutletContext<WorkspaceContext>();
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
		if (!loading && !focused.current) {
			focused.current = true;
			focusLibrary();
		}
	}, [focusLibrary, loading]);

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

	function updateSearch(value: string) {
		setSelectedIds(emptySelection);
		uiStore.getState().setLibraryQuery(value);
	}

	const toggleSelection = useCallback((id: string, checked: boolean) => {
		setSelectedIds((previous) => {
			if (previous.has(id) === checked) return previous;
			const next = new Set(previous);
			if (checked) next.add(id);
			else next.delete(id);
			return next.size ? next : emptySelection;
		});
	}, []);

	function selectShown(checked: boolean) {
		setSelectedIds((previous) => {
			const next = new Set(previous);
			for (const { id } of visible) {
				if (checked) next.add(id);
				else next.delete(id);
			}
			return next.size ? next : emptySelection;
		});
	}

	function clearSelection(preserveScroll: boolean) {
		setSelectedIds(emptySelection);
		const target =
			document.getElementById(selectionId) ?? document.getElementById("library-heading");
		target?.focus({ preventScroll: preserveScroll });
	}

	function confirmSelection() {
		if (!searchSettled || selected.length === 0) return;
		const selectionInListOrder = ordered.filter(({ id }) => selectedIds.has(id));
		openDialog({
			type: "delete-many",
			resumeIds: selectionInListOrder.map(({ id }) => id),
			resumeNames: selectionInListOrder.slice(0, 3).map(({ title }) => displayResumeTitle(title)),
			triggerId: deleteSelectedId,
			fallbackId: "library-heading",
			successFocusId: selected.length === resumes.length ? "library-heading" : selectionId,
			onDeleted: () => setSelectedIds(emptySelection),
		});
	}

	return (
		<>
			<header className="workspace-toolbar border-b bg-surface" data-print-hide="true">
				<div className="workspace-toolbar-inner mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2">
					<WorkspaceBrand />
					<div className="flex items-center sm:gap-1 [&>button]:px-1 min-[360px]:[&>button]:px-2">
						<Button
							id={transferId}
							type="button"
							variant="ghost"
							size="sm"
							className="pointer-coarse:min-h-11"
							disabled={busy}
							onClick={() => openDialog({ type: "transfer", triggerId: transferId })}
						>
							Transfer
						</Button>
						<BackupMenu
							textOnly
							disabled={busy}
							onError={onError}
							openDialog={openDialog}
							showNotice={showNotice}
						/>
						<ThemeMenu onError={onError} textOnly />
					</div>
				</div>
			</header>
			<main
				id="workspace-main"
				tabIndex={-1}
				aria-busy={loading || undefined}
				className="resume-library mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6"
				data-selection-active={selected.length > 0 || undefined}
				data-print-hide="true"
			>
				<div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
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
				{!loading && resumes.length === 0 && (
					<EmptyWorkspace
						onCreateBlank={createBlank}
						onCreateSample={() => {
							void editorStore.getState().createSampleResume().then(openCreated).catch(onError);
						}}
					/>
				)}
				{resumes.length > 0 && (
					<div className="flex min-w-0 flex-wrap items-center gap-2">
						<Field className="min-w-0 flex-1 basis-36 sm:max-w-xs">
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
									className="ps-9 pointer-coarse:min-h-11 pointer-coarse:text-base"
									value={query}
									onChange={(event) => updateSearch(event.target.value)}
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
					{selected.length > 0 && [selectionCount, hiddenCount].filter(Boolean).join(" · ")}
				</p>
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
									updateSearch("");
									searchInput.current?.focus();
								}}
							>
								Clear search
							</Button>
						</EmptyContent>
					</Empty>
				)}
				{matches.length > 0 && (
					<div>
						<div className="flex flex-wrap items-center justify-between gap-x-3 px-2 pb-1 sm:px-3">
							<span className="font-mono text-xs text-muted-foreground">
								{nextMatch
									? `${visibleCount} of ${matches.length.toLocaleString()} shown`
									: `${matches.length.toLocaleString()} ${matches.length === 1 ? "resume" : "resumes"}`}
							</span>
							<LibraryCheckbox
								id={selectionId}
								label={`${selectLabel} resumes`}
								checked={allShownSelected}
								mixed={selectedShown > 0 && !allShownSelected}
								disabled={selectionDisabled}
								onChange={selectShown}
							>
								<span className="text-sm font-medium">{selectLabel}</span>
							</LibraryCheckbox>
							{selected.length > 0 && (
								<Button
									type="button"
									variant="ghost"
									className="sr-only ms-auto focus:not-sr-only"
									disabled={selectionDisabled}
									onClick={() => document.getElementById(downloadSelectedId)?.focus()}
								>
									Go to selection actions
								</Button>
							)}
						</div>
						<ResumeRows
							resumes={visible}
							busy={busy}
							selectionDisabled={selectionDisabled}
							openDialog={openDialog}
							onDuplicate={duplicate}
							onSelect={toggleSelection}
							selectedIds={selectedIds}
						/>
					</div>
				)}
				{nextMatch && (
					<Button
						type="button"
						variant="supporting"
						className="self-center pointer-coarse:min-h-11"
						disabled={selectionDisabled}
						onClick={() => {
							const nextId = resumeRowId(nextMatch.id);
							nextRowFocus.current = hasSelection ? `${nextId}-select` : nextId;
							uiStore.getState().showMoreLibraryRows();
						}}
					>
						Show more resumes
					</Button>
				)}
				<LibrarySelectionBar
					selected={selected}
					count={selectionCount}
					hiddenCount={hiddenCount}
					disabled={selectionDisabled}
					onError={onError}
					showNotice={showNotice}
					setSelectionToolbar={setSelectionToolbar}
					onSend={() =>
						openDialog({
							type: "transfer",
							resumeIds: selected.map(({ id }) => id),
							triggerId: downloadSelectedId,
							fallbackId: "library-heading",
						})
					}
					clearAction={
						<Button
							type="button"
							variant="ghost"
							className="text-muted-foreground pointer-coarse:min-h-11"
							disabled={busy}
							onClick={(event) => clearSelection(event.detail > 0)}
						>
							Clear
						</Button>
					}
				>
					<Button
						id={deleteSelectedId}
						type="button"
						variant="ghost"
						className="text-destructive pointer-coarse:min-h-11"
						aria-label="Delete selected resumes"
						disabled={selectionDisabled}
						onClick={confirmSelection}
					>
						<Trash2Icon data-icon="inline-start" /> Delete
					</Button>
				</LibrarySelectionBar>
			</main>
		</>
	);
}
