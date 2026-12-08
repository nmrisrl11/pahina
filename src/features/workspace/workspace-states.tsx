import { CircleAlertIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
} from "@/components/ui/empty";
import { useStore } from "zustand";
import { editorStore } from "@/stores/editor-store";

type EmptyWorkspaceProps = {
	onCreateBlank: () => void;
	onCreateSample: () => void;
};

export function LibraryLoading() {
	return (
		<main id="workspace-main" tabIndex={-1} className="flex-1 p-6 text-sm text-muted-foreground">
			<p role="status">Opening Library…</p>
		</main>
	);
}

export function EmptyWorkspace({ onCreateBlank, onCreateSample }: EmptyWorkspaceProps) {
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	return (
		<Empty className="page-state min-h-0 overflow-y-auto" data-print-hide="true">
			<EmptyMedia className="page-state-art mb-0" aria-hidden="true">
				<span className="page-state-sheet page-state-sheet-back" />
				<span className="page-state-sheet page-state-sheet-front" />
			</EmptyMedia>
			<EmptyHeader className="page-state-copy">
				<h2 className="page-state-heading">No resumes yet</h2>
				<EmptyDescription className="page-state-description">
					Have a backup? Import it from the Backup menu.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent className="flex-row flex-wrap justify-center gap-2">
				<Button type="button" className="page-state-action" disabled={busy} onClick={onCreateBlank}>
					<PlusIcon data-icon="inline-start" /> New blank
				</Button>
				<Button
					type="button"
					variant="ghost"
					className="page-state-action"
					disabled={busy}
					onClick={onCreateSample}
				>
					Try a sample
				</Button>
			</EmptyContent>
		</Empty>
	);
}

export function WorkspaceRecovery({
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: ReactNode;
}) {
	const heading = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		heading.current?.focus();
	}, []);

	return (
		<main
			id="workspace-main"
			tabIndex={-1}
			className="workspace-recovery grid min-h-dvh content-center text-center"
			aria-labelledby="recovery-heading"
			data-print-hide="true"
		>
			<div className="mx-auto flex w-full max-w-md min-w-0 flex-col items-center gap-4">
				<span
					className="grid size-9 place-items-center rounded-full bg-danger/10 text-danger"
					aria-hidden="true"
				>
					<CircleAlertIcon className="size-4" />
				</span>
				<h1
					id="recovery-heading"
					ref={heading}
					tabIndex={-1}
					className="page-state-heading"
					aria-describedby="recovery-description"
				>
					{title}
				</h1>
				<p id="recovery-description" className="max-w-xs text-sm/relaxed text-muted-foreground">
					{description}
				</p>
				{children}
			</div>
		</main>
	);
}
