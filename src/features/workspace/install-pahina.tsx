import {
	ChevronDownIcon,
	DownloadIcon,
	EllipsisVerticalIcon,
	PanelTopIcon,
	PlusIcon,
	ShareIcon,
	SquarePlusIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { exportWorkspace } from "@/features/workspace/workspace-backup";
import {
	appInstallStore,
	confirmManualInstall,
	promptAppInstall,
	type InstallMethod,
} from "@/lib/app-install";
import { cn } from "@/lib/utils";

const androidSteps = [
	{
		Icon: EllipsisVerticalIcon,
		title: "Open Chrome’s menu",
		detail: "Tap the three dots and choose Add to Home screen or Install app.",
	},
	{
		Icon: PlusIcon,
		title: "Confirm and open Pahina",
		detail: "Confirm Add to home screen if asked, then open Pahina from your home screen.",
	},
];

const iosSteps = [
	{
		Icon: ShareIcon,
		title: "Open Share",
		detail: "In Safari, tap Share in the toolbar or open the page menu and choose Share.",
	},
	{
		Icon: SquarePlusIcon,
		title: "Choose Add to Home Screen",
		detail: "If you can’t find it, scroll down and look under Edit Actions.",
	},
	{
		Icon: PlusIcon,
		title: "Confirm and add",
		detail: "Turn on Open as Web App if shown, tap Add, then open Pahina from your Home Screen.",
	},
];

const macSteps = [
	{
		Icon: PanelTopIcon,
		title: "Choose File → Add to Dock",
		detail: "Open the File menu in Safari. You can also find Add to Dock under Share.",
	},
	{
		Icon: PlusIcon,
		title: "Click Add",
		detail: "Open Pahina from your Dock.",
	},
];

const installButtonClass = "shrink-0 pointer-coarse:min-h-11";
const installLabel = (
	<>
		<DownloadIcon data-icon="inline-start" className="max-[359px]:hidden" />
		<span className="sm:hidden">Install</span>
		<span className="hidden sm:inline">Install Pahina</span>
	</>
);

function ManualInstallGuide({ method }: { method: Exclude<InstallMethod, "native"> }) {
	const mobile = method !== "mac";
	const steps = { android: androidSteps, ios: iosSteps, mac: macSteps }[method];
	const [open, setOpen] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [backupStatus, setBackupStatus] = useState<"started" | "error" | null>(null);
	const confirmed = useRef(false);
	const title = useRef<HTMLHeadingElement>(null);

	async function downloadBackup() {
		setExporting(true);
		setBackupStatus(null);
		try {
			await exportWorkspace();
			setBackupStatus("started");
		} catch {
			setBackupStatus("error");
		} finally {
			setExporting(false);
		}
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button
					id="install-pahina-action"
					type="button"
					size="sm"
					variant="ghost"
					className={installButtonClass}
					aria-label="Install Pahina"
				>
					{installLabel}
				</Button>
			</DialogTrigger>
			<DialogContent
				placement={mobile ? "mobile-sheet" : "center"}
				className="sm:max-w-md pointer-coarse:**:data-[slot=dialog-close]:size-11"
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					title.current?.focus();
				}}
				onCloseAutoFocus={(event) => {
					if (!confirmed.current) return;
					event.preventDefault();
					confirmManualInstall();
					document.getElementById("workspace-main")?.focus({ preventScroll: true });
				}}
			>
				<DialogHeader className="flex-row items-start gap-3 pe-8 pointer-coarse:pe-11">
					<img
						src="/icons/icon-192.png"
						alt=""
						width={40}
						height={40}
						className="size-10 shrink-0 rounded-lg"
					/>
					<div className="flex min-w-0 flex-col gap-1">
						<DialogTitle
							ref={title}
							tabIndex={-1}
							className="font-display text-xl leading-tight outline-none sm:text-2xl"
						>
							{mobile ? "Add Pahina to your Home Screen" : "Add Pahina to your Dock"}
						</DialogTitle>
						<DialogDescription>
							{method === "android"
								? "If you canceled the final confirmation, try again from Chrome’s menu."
								: "Open Pahina directly and edit offline after setup."}
						</DialogDescription>
					</div>
				</DialogHeader>
				<ol className="grid gap-3 border-y py-3">
					{steps.map(({ Icon, title, detail }) => (
						<li key={title} className="flex items-start gap-3">
							<span
								className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"
								aria-hidden="true"
							>
								<Icon className="size-4" />
							</span>
							<div className="grid gap-0.5">
								<p className="font-medium">{title}</p>
								<p className="text-sm text-muted-foreground">{detail}</p>
							</div>
						</li>
					))}
				</ol>
				{method === "ios" && (
					<p className="text-xs text-muted-foreground">
						If your browser’s Share menu doesn’t offer Add to Home Screen, open Pahina in Safari.
					</p>
				)}
				<details className="group min-w-0 text-sm">
					<summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm font-medium focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
						Bring your saved resumes
						<ChevronDownIcon
							aria-hidden="true"
							className="size-4 text-muted-foreground transition-transform duration-150 ease-out group-open:rotate-180 motion-reduce:transition-none"
						/>
					</summary>
					<div className="mt-2 grid gap-2">
						<p className="text-muted-foreground">
							The installed app can have separate storage. Save a backup here, then use{" "}
							<strong>Backup → Import JSON</strong> in the installed app.
						</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={exporting}
							onClick={() => void downloadBackup()}
							className="justify-self-start pointer-coarse:min-h-11"
						>
							<DownloadIcon data-icon="inline-start" />
							{exporting ? "Exporting…" : "Export backup"}
						</Button>
						{backupStatus === "started" && (
							<p role="status" className="text-muted-foreground">
								Backup download started.
							</p>
						)}
						{backupStatus === "error" && (
							<p role="alert" className="text-destructive">
								Couldn’t export your backup. Try again.
							</p>
						)}
					</div>
				</details>
				<DialogFooter
					className={cn(mobile && "max-sm:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]")}
				>
					<Button
						type="button"
						className="pointer-coarse:min-h-11"
						onClick={() => {
							confirmed.current = true;
							setOpen(false);
						}}
					>
						{mobile ? "I’ve added it" : "I’ve added it to the Dock"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export function InstallPahina({ onError }: { onError: (error: unknown) => void }) {
	const method = useStore(appInstallStore, (state) => state.method);
	const prompting = useStore(appInstallStore, (state) => state.prompting);
	if (!method) return null;

	if (method !== "native") return <ManualInstallGuide method={method} />;
	return (
		<Button
			type="button"
			size="sm"
			variant="ghost"
			className={installButtonClass}
			aria-label="Install Pahina"
			aria-disabled={prompting}
			onClick={(event) => {
				const restoreFocus = document.activeElement === event.currentTarget;
				void promptAppInstall()
					.catch(onError)
					.finally(() => {
						if (!restoreFocus) return;
						requestAnimationFrame(() => {
							if (document.activeElement !== document.body) return;
							const target =
								document.getElementById("install-pahina-action") ??
								document.getElementById("workspace-main");
							target?.focus({ preventScroll: true });
						});
					});
			}}
		>
			{installLabel}
		</Button>
	);
}
