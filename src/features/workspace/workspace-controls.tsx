import { DatabaseBackupIcon, DownloadIcon, FilePlus2Icon, UploadIcon } from "lucide-react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportActiveResume, exportWorkspace } from "@/features/workspace/workspace-backup";
import type { WorkspaceContext } from "@/features/workspace/workspace-navigation";
import { uiStore } from "@/stores/ui-store";

export function WorkspaceBrand() {
	return (
		<span className="flex shrink-0 items-center gap-0.5" translate="no">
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
			<span className="font-display text-2xl leading-none">Pahina</span>
		</span>
	);
}

export function BackupMenu({
	disabled,
	compact = false,
	textOnly = false,
	includeCurrent = false,
	onError,
	openDialog,
	showNotice,
}: Pick<WorkspaceContext, "onError" | "openDialog" | "showNotice"> & {
	disabled: boolean;
	compact?: boolean;
	textOnly?: boolean;
	includeCurrent?: boolean;
}) {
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
				<Button id={triggerId} variant="ghost" size="sm" disabled={disabled} aria-label="Backup">
					{!textOnly && <DatabaseBackupIcon data-icon="inline-start" />}
					<span className={compact ? "sr-only sm:not-sr-only" : undefined}>Backup</span>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				onCloseAutoFocus={(event) => {
					if (uiStore.getState().overlay?.type === "import") event.preventDefault();
				}}
			>
				<DropdownMenuGroup>
					{includeCurrent && (
						<DropdownMenuItem
							onSelect={() => {
								void exportActiveResume()
									.then((exported) => {
										if (exported)
											showNotice({ message: "Backup download started", download: true });
									})
									.catch(onError);
							}}
						>
							<DownloadIcon />
							Export JSON
						</DropdownMenuItem>
					)}
					<DropdownMenuItem
						onSelect={() => {
							void exportWorkspace()
								.then(() => showNotice({ message: "Backup download started", download: true }))
								.catch(onError);
						}}
					>
						<FilePlus2Icon />
						Export all
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => openDialog({ type: "import", triggerId })}>
						<UploadIcon />
						Import JSON
					</DropdownMenuItem>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
