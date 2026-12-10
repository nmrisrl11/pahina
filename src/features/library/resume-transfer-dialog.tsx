import { useLiveQuery } from "dexie-react-hooks";
import { ArrowDownLeftIcon, ArrowLeftIcon, ArrowUpRightIcon, ChevronRightIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { ReceiveResumeTransfer } from "@/features/library/receive-resume-transfer";
import { SendResumeTransfer } from "@/features/library/send-resume-transfer";
import { displayResumeTitle } from "@/lib/resume-text";
import { transferResumeLimit } from "@/schemas/resume-transfer-schema";

const transferViews = {
	choose: {
		title: "Device transfer",
		description: "Send or receive copies between devices.",
	},
	select: { title: "Select resumes to send", description: "Choose resumes from your Library." },
	send: {
		title: "Send resumes",
		description: undefined,
	},
	receive: {
		title: "Receive resumes",
		description: undefined,
	},
};

const transferDirections = [
	{
		view: "select",
		label: "Send",
		description: "Choose resumes from this Library.",
		icon: ArrowUpRightIcon,
	},
	{
		view: "receive",
		label: "Receive",
		description: "Scan a QR code or enter a pairing code.",
		icon: ArrowDownLeftIcon,
	},
] as const;

function SelectResumes({
	selected,
	setSelected,
	onContinue,
}: {
	selected: readonly string[];
	setSelected: (ids: string[]) => void;
	onContinue: (ids: string[]) => void;
}) {
	const resumes = useLiveQuery(() => resumeRepository.listSummaries().catch(() => null), []);
	if (resumes === undefined) return <p role="status">Loading resumes…</p>;
	if (resumes === null)
		return <p role="alert">Could not load the Library. Reopen the dialog to try again.</p>;
	if (!resumes.length)
		return <p className="text-muted-foreground">Your Library has no resumes to send.</p>;
	const ids = resumes.filter(({ id }) => selected.includes(id)).map(({ id }) => id);
	const atLimit = ids.length >= transferResumeLimit;

	return (
		<>
			<ul
				className="subtle-scrollbar max-h-[min(50dvh,20rem)] min-w-0 divide-y overflow-y-auto rounded-md border"
				aria-label="Resumes to send"
			>
				{resumes.map(({ id, title }) => {
					const checked = ids.includes(id);
					return (
						<li key={id}>
							<label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted">
								<input
									type="checkbox"
									className="size-4 shrink-0 accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
									checked={checked}
									disabled={atLimit && !checked}
									onChange={(event) =>
										setSelected(
											event.target.checked
												? [...ids, id]
												: ids.filter((selectedId) => selectedId !== id),
										)
									}
								/>
								<span dir="auto" className="min-w-0 wrap-anywhere">
									{displayResumeTitle(title)}
								</span>
							</label>
						</li>
					);
				})}
			</ul>
			<DialogFooter className="sm:items-center sm:justify-between">
				<p role="status" className="text-sm text-muted-foreground">
					{atLimit ? `Limit of ${transferResumeLimit} selected` : `${ids.length} selected`}
				</p>
				<Button disabled={!ids.length} onClick={() => onContinue(ids)}>
					Continue
				</Button>
			</DialogFooter>
		</>
	);
}

export function ResumeTransferDialog({
	resumeIds,
	onClose,
	restoreFocus,
	onImported,
}: {
	resumeIds?: readonly string[];
	onClose: () => void;
	restoreFocus: (event: Event) => void;
	onImported: (count: number, snapshots: number) => void;
}) {
	const [busy, setBusy] = useState(false);
	const [view, setView] = useState<keyof typeof transferViews>(resumeIds ? "send" : "choose");
	const [selected, setSelected] = useState<readonly string[]>(resumeIds ?? []);
	const titleRef = useRef<HTMLHeadingElement>(null);
	const { title, description } = transferViews[view];
	const showBack = !resumeIds && view !== "choose" && !busy;
	useLayoutEffect(() => {
		titleRef.current?.focus();
	}, [view]);
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !busy) onClose();
			}}
		>
			<DialogContent
				className={view === "receive" || view === "send" ? "sm:max-w-lg" : "sm:max-w-md"}
				{...(!description && { "aria-describedby": undefined })}
				showCloseButton={!busy}
				onCloseAutoFocus={restoreFocus}
			>
				<DialogHeader className="pe-8">
					{showBack && (
						<Button
							className="-ms-2 mb-1 self-start"
							size="sm"
							variant="ghost"
							onClick={() => setView(view === "send" ? "select" : "choose")}
						>
							<ArrowLeftIcon data-icon="inline-start" /> Back
						</Button>
					)}
					<DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">
						{title}
					</DialogTitle>
					{description && <DialogDescription>{description}</DialogDescription>}
				</DialogHeader>
				{view === "choose" && (
					<>
						<div className="divide-y rounded-md border">
							{transferDirections.map(({ view, label, description, icon: Icon }) => (
								<Button
									key={view}
									variant="ghost"
									className="relative min-h-14 w-full justify-start gap-3 rounded-none px-3 py-2.5 text-start first:rounded-t-md last:rounded-b-md focus-visible:z-10 focus-visible:outline-offset-0"
									aria-labelledby={`transfer-${view}-label`}
									aria-describedby={`transfer-${view}-description`}
									onClick={() => setView(view)}
								>
									<Icon aria-hidden="true" className="text-muted-foreground" />
									<span className="grid min-w-0 flex-1 gap-0.5">
										<span id={`transfer-${view}-label`}>{label}</span>
										<span
											id={`transfer-${view}-description`}
											className="text-xs font-normal text-muted-foreground"
										>
											{description}
										</span>
									</span>
									<ChevronRightIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
								</Button>
							))}
						</div>
						<p className="text-xs text-muted-foreground">
							Both devices need internet. Use a JSON backup when offline.
						</p>
					</>
				)}
				{view === "select" && (
					<SelectResumes
						selected={selected}
						setSelected={setSelected}
						onContinue={(ids) => {
							setSelected(ids);
							setView("send");
						}}
					/>
				)}
				{view === "send" && <SendResumeTransfer resumeIds={selected} onClose={onClose} />}
				{view === "receive" && (
					<ReceiveResumeTransfer
						busy={busy}
						setBusy={setBusy}
						onClose={onClose}
						onImported={onImported}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}
