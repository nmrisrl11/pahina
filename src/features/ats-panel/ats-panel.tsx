import {
	ArrowRightIcon,
	CheckIcon,
	FileSearchIcon,
	InfoIcon,
	ShieldCheckIcon,
	TriangleAlertIcon,
} from "lucide-react";
import { useDeferredValue, useMemo, useRef } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import {
	Popover,
	PopoverContent,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import { findingEditorTarget } from "@/features/ats-panel/ats-navigation";
import { JobKeywordsDialog } from "@/features/ats-panel/job-keywords-dialog";
import { useEditorFocus } from "@/features/editor/editor-controls";
import { useWideWorkspace } from "@/hooks/use-wide-workspace";
import { checkAts, type AtsFinding } from "@/lib/ats-checker";

import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const setOpen = (open: boolean) => {
	const { overlay, setOverlay } = uiStore.getState();
	if (open || overlay?.type === "ats") setOverlay(open ? { type: "ats" } : null);
};
const atsTriggerId = "ats-check-trigger";

const groups = [
	{ severity: "warning", title: "Warnings", Icon: TriangleAlertIcon, color: "text-warn" },
	{ severity: "info", title: "Suggestions", Icon: InfoIcon, color: "text-muted-foreground" },
	{ severity: "pass", title: "Passed checks", Icon: CheckIcon, color: "text-pass" },
] as const;

function noteKey(note: AtsFinding) {
	const { sectionId, entryId, itemId } = note.target ?? {};
	return JSON.stringify([note.check, sectionId, entryId, itemId]);
}

function findingAction(note: AtsFinding) {
	if (note.severity === "pass") return;
	if (note.check === "page-overflow") return "Open preview";
	if (note.check === "standard-headings") return "Restore heading";
	return "Edit";
}

function AtsFindings({
	findings,
	onAction,
}: {
	findings: AtsFinding[];
	onAction: (note: AtsFinding) => void;
}) {
	return (
		<div className="flex flex-col gap-4">
			{groups.map(({ severity, title, Icon, color }) => {
				const notes = findings.filter((note) => note.severity === severity);
				if (!notes.length) return null;

				return (
					<section key={severity} className="flex flex-col gap-1.5">
						<h3 className="flex items-center gap-1.5 text-xs font-medium">
							<Icon className={`size-3.5 ${color}`} aria-hidden="true" />
							{title}
						</h3>
						<ul className="divide-y">
							{notes.map((note) => {
								const action = findingAction(note);
								return (
									<li
										key={noteKey(note)}
										className="flex min-w-0 flex-wrap items-center justify-between gap-x-1.5 gap-y-1 py-1.5"
									>
										<span className="min-w-[min(100%,8rem)] flex-1 text-sm wrap-anywhere text-muted-foreground">
											{note.message}
										</span>
										{action && (
											<Button
												variant="ghost"
												size="sm"
												aria-label={`${action} · ${note.message}`}
												onClick={() => onAction(note)}
											>
												{action}
											</Button>
										)}
									</li>
								);
							})}
						</ul>
					</section>
				);
			})}
		</div>
	);
}

export function AtsPanel({ disabled }: { disabled: boolean }) {
	const desktop = useWideWorkspace();
	const focus = useEditorFocus();
	const navigating = useRef(false);
	const content = useStore(
		editorStore,
		useShallow(({ draft }) => {
			if (!draft) return null;
			const { basics, summary, experience, projects, customSections, sectionOrder } = draft;
			return { basics, summary, experience, projects, customSections, sectionOrder };
		}),
	);
	const deferred = useDeferredValue(content);
	const resumeId = useStore(editorStore, (state) => state.metadata?.id);
	const estimate = useStore(uiStore, ({ pageEstimate }) => pageEstimate);
	const open = useStore(uiStore, ({ overlay }) => overlay?.type === "ats");
	const keywordsOpen = useStore(uiStore, ({ overlay }) => overlay?.type === "job-keywords");
	const findings = useMemo(
		() => (deferred ? checkAts(deferred, estimate ?? undefined) : []),
		[deferred, estimate],
	);
	const count = findings.reduce((num, finding) => num + Number(finding.severity !== "pass"), 0);
	const warning = findings.some(({ severity }) => severity === "warning");
	const statusText = count === 0 ? "All clear" : count === 1 ? "1 note" : `${count} notes`;

	function act(note: AtsFinding) {
		const ui = uiStore.getState();
		if (note.check === "page-overflow") {
			navigating.current = true;
			ui.setMode("preview");
			ui.setOverlay(null);
			focus("resume-preview-scroll");
			return;
		}

		const editor = editorStore.getState();
		if (note.check === "standard-headings" && note.target?.sectionId) {
			editor.restoreStandardHeading(note.target.sectionId);
			focus("ats-check-title");
			return;
		}
		if (!editor.draft || !editor.metadata) return;
		const target = findingEditorTarget(note, editor.draft, editor.metadata.id);
		if (target) {
			navigating.current = true;
			ui.requestEditorFocus(target);
		}
	}

	const onCloseAutoFocus = (event: Event) => {
		if (navigating.current) event.preventDefault();
		navigating.current = false;
	};
	const trigger = (
		<Button
			id={atsTriggerId}
			variant="ghost"
			size="sm"
			disabled={disabled || !content}
			className="rounded-full max-[359px]:px-1.5"
			aria-label={`ATS Check, ${content ? statusText : "Unavailable"}`}
		>
			<ShieldCheckIcon data-icon="inline-start" className={warning ? "text-warn" : "text-pass"} />
			ATS
			<span
				aria-hidden="true"
				className="hidden text-xs text-muted-foreground tabular-nums sm:inline"
			>
				{content && <>· {count > 99 ? "99+ notes" : statusText}</>}
			</span>
		</Button>
	);
	const panelBody = (
		<>
			<div className="border-b pb-3">
				<Button
					type="button"
					variant="supporting"
					className="w-full gap-2.5 px-3 py-2.5 text-left"
					aria-labelledby="ats-keywords-action"
					aria-describedby="ats-keywords-description"
					onClick={() => {
						navigating.current = true;
						uiStore.getState().setOverlay({ type: "job-keywords" });
					}}
				>
					<FileSearchIcon aria-hidden="true" className="text-muted-foreground" />
					<span className="flex min-w-0 flex-1 flex-col gap-0.5">
						<span id="ats-keywords-action">Match job keywords</span>
						<span
							id="ats-keywords-description"
							className="text-xs font-normal text-muted-foreground"
						>
							Compare your resume with a job description.
						</span>
					</span>
					<ArrowRightIcon aria-hidden="true" className="text-muted-foreground" />
				</Button>
			</div>
			<AtsFindings findings={findings} onAction={act} />
		</>
	);

	const panel = desktop ? (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>{trigger}</PopoverTrigger>
			<PopoverContent
				align="end"
				sideOffset={14}
				collisionPadding={12}
				aria-labelledby="ats-check-title"
				className="subtle-scrollbar max-h-[min(26rem,var(--radix-popover-content-available-height))] w-80 overflow-y-auto overscroll-contain"
				onCloseAutoFocus={onCloseAutoFocus}
			>
				<PopoverHeader>
					<PopoverTitle id="ats-check-title" tabIndex={-1}>
						ATS Check
					</PopoverTitle>
				</PopoverHeader>
				{panelBody}
			</PopoverContent>
		</Popover>
	) : (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{trigger}</DialogTrigger>
			<DialogContent
				className="subtle-scrollbar max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain"
				onCloseAutoFocus={onCloseAutoFocus}
			>
				<DialogHeader>
					<DialogTitle>
						<span id="ats-check-title" tabIndex={-1}>
							ATS Check
						</span>
					</DialogTitle>
					<DialogDescription>Review warnings and suggestions for this resume.</DialogDescription>
				</DialogHeader>
				{panelBody}
			</DialogContent>
		</Dialog>
	);
	return (
		<>
			{panel}
			<JobKeywordsDialog
				key={resumeId}
				open={keywordsOpen}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					focus(atsTriggerId);
				}}
			/>
		</>
	);
}
