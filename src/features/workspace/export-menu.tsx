import { ChevronDownIcon, DownloadIcon, FileTextIcon, PrinterIcon } from "lucide-react";
import { useRef, useState } from "react";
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
import {
	downloadActiveResume,
	type ResumeDownloadFormat,
} from "@/features/workspace/workspace-commands";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

export function ExportMenu({
	disabled,
	canPrint,
	print,
	onError,
}: {
	disabled: boolean;
	canPrint: boolean;
	print: () => void;
	onError: (error: unknown) => void;
}) {
	const hasResume = useStore(editorStore, ({ metadata }) => metadata !== null);
	const open = useStore(uiStore, ({ overlay }) => overlay?.type === "export");
	const [preparing, setPreparing] = useState(false);
	const pending = useRef(false);

	async function download(format: ResumeDownloadFormat) {
		if (pending.current) return;
		pending.current = true;
		setPreparing(true);
		try {
			await downloadActiveResume(format);
		} catch (error) {
			onError(error);
		} finally {
			pending.current = false;
			setPreparing(false);
		}
	}

	return (
		<DropdownMenu
			open={open}
			onOpenChange={(next) => {
				const { overlay, setOverlay } = uiStore.getState();
				if (next || overlay?.type === "export") setOverlay(next ? { type: "export" } : null);
			}}
		>
			<DropdownMenuTrigger asChild>
				<Button
					size="sm"
					disabled={disabled || !hasResume}
					className="ml-auto disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
					aria-busy={preparing}
				>
					<DownloadIcon data-icon="inline-start" className="min-[360px]:max-sm:hidden" />
					<span className="sr-only min-[360px]:not-sr-only">
						{preparing ? "Preparing…" : "Export"}
					</span>
					<ChevronDownIcon data-icon="inline-end" className="max-[359px]:hidden" />
				</Button>
			</DropdownMenuTrigger>
			<span role="status" className="sr-only">
				{preparing ? "Preparing download…" : ""}
			</span>
			<DropdownMenuContent align="end" className="w-52">
				<DropdownMenuGroup>
					<DropdownMenuItem disabled={preparing} onSelect={() => void download("pdf")}>
						<DownloadIcon />
						Download PDF
					</DropdownMenuItem>
					<DropdownMenuItem disabled={!canPrint} onSelect={print}>
						<PrinterIcon />
						Print / save as PDF
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem disabled={preparing} onSelect={() => void download("docx")}>
						<FileTextIcon />
						Word (.docx)
					</DropdownMenuItem>
					<DropdownMenuItem disabled={preparing} onSelect={() => void download("txt")}>
						<FileTextIcon />
						Plain text (.txt)
					</DropdownMenuItem>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
