import type { WorkspaceDialog } from "@/stores/ui-store";
import type { WorkspaceSuccess } from "@/features/workspace/workspace-notices";

export type DialogRequest = { triggerId: string; fallbackId?: string } & WorkspaceDialog;

export type WorkspaceContext = {
	isInitialLocation: boolean;
	onError: (error: unknown) => void;
	openDialog: (request: DialogRequest) => void;
	focusLibrary: () => void;
	showNotice: (notice: WorkspaceSuccess) => void;
	setSelectionToolbar: (toolbar: HTMLDivElement | null) => void;
};

export function resumePath(id: string): string {
	return `/resume/${encodeURIComponent(id)}`;
}

export function resumeRowId(id: string): string {
	return `library-resume-${id}`;
}
