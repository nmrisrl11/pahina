import { CheckIcon, CircleAlertIcon, DownloadIcon, XIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { editorStore } from "@/stores/editor-store";
import { useStore } from "zustand";

export type WorkspaceSuccess = {
	message: string;
	detail?: string;
	download?: boolean;
};
export type WorkspaceNotice = WorkspaceSuccess & { error?: boolean; canReload?: boolean };

const noticeDuration = 5_000;
const dockGap = 12;

function Notice({
	notice,
	dismiss,
	onError,
}: {
	notice: WorkspaceNotice;
	dismiss: (notice: WorkspaceNotice) => void;
	onError: (error: unknown) => void;
}) {
	const element = useRef<HTMLDivElement>(null);
	const previousFocus = useRef<HTMLElement | null>(null);
	useEffect(() => {
		const toast = element.current;
		if (!toast || notice.error) return;

		let remaining = noticeDuration;
		let started = 0;
		let timer: number | undefined;
		let hovered = window.matchMedia("(any-hover: hover)").matches && toast.matches(":hover");
		let focused = toast.contains(document.activeElement);

		function updateTimer() {
			if (hovered || focused || document.hidden) {
				if (timer !== undefined) {
					window.clearTimeout(timer);
					remaining -= performance.now() - started;
					timer = undefined;
				}
			} else if (timer === undefined) {
				started = performance.now();
				timer = window.setTimeout(() => dismiss(notice), Math.max(0, remaining));
			}
		}
		function enter(event: PointerEvent) {
			if (event.pointerType === "touch") return;
			hovered = true;
			updateTimer();
		}
		function leave() {
			hovered = false;
			updateTimer();
		}
		function focusIn() {
			focused = true;
			updateTimer();
		}
		function focusOut(event: FocusEvent) {
			focused = event.relatedTarget instanceof Node && toast!.contains(event.relatedTarget);
			updateTimer();
		}
		toast.addEventListener("pointerenter", enter);
		toast.addEventListener("pointerleave", leave);
		toast.addEventListener("focusin", focusIn);
		toast.addEventListener("focusout", focusOut);
		document.addEventListener("visibilitychange", updateTimer);
		updateTimer();
		return () => {
			window.clearTimeout(timer);
			toast.removeEventListener("pointerenter", enter);
			toast.removeEventListener("pointerleave", leave);
			toast.removeEventListener("focusin", focusIn);
			toast.removeEventListener("focusout", focusOut);
			document.removeEventListener("visibilitychange", updateTimer);
		};
	}, [notice, dismiss]);

	const Icon = notice.error ? CircleAlertIcon : notice.download ? DownloadIcon : CheckIcon;
	const expanded = Boolean(notice.detail || notice.canReload);
	return (
		<div
			ref={element}
			className={cn(
				"workspace-toast pointer-events-auto flex min-w-0 gap-2.5 rounded-lg border bg-surface px-2.5 py-2 text-sm",
				expanded ? "items-start" : "items-center",
			)}
			onFocus={(event) => {
				const previous = event.relatedTarget;
				if (previous instanceof HTMLElement && !event.currentTarget.contains(previous)) {
					previousFocus.current = previous;
				}
			}}
		>
			<Icon
				aria-hidden="true"
				className={cn(
					"size-4 shrink-0",
					expanded && "mt-1",
					notice.error ? "text-destructive" : "text-muted-foreground",
				)}
			/>
			<div className="min-w-0 flex-1 py-0.5 wrap-anywhere">
				<div role={notice.error ? "alert" : "status"}>
					<p className="font-medium">{notice.message}</p>
					{notice.detail && <p className="mt-0.5 text-xs text-muted-foreground">{notice.detail}</p>}
				</div>
				{notice.canReload && (
					<Button
						variant="supporting"
						size="sm"
						className="mt-2 pointer-coarse:min-h-11"
						onClick={() => {
							void editorStore
								.getState()
								.flush()
								.then(() => window.location.reload())
								.catch(onError);
						}}
					>
						Reload Pahina
					</Button>
				)}
			</div>
			<Button
				variant="ghost"
				size="icon-sm"
				className="pointer-coarse:size-11"
				aria-label="Dismiss message"
				onClick={() => {
					const previous = previousFocus.current;
					const returnFocus =
						previous?.isConnected && !previous.matches(":disabled")
							? previous
							: document.getElementById("workspace-main");
					if (element.current?.contains(document.activeElement))
						returnFocus?.focus({ preventScroll: true });
					dismiss(notice);
				}}
			>
				<XIcon />
			</Button>
		</div>
	);
}

export function WorkspaceNotices({
	notice,
	dismiss,
	onError,
	toolbar,
	shell,
	children,
}: {
	notice?: WorkspaceNotice;
	dismiss: (notice: WorkspaceNotice) => void;
	onError: (error: unknown) => void;
	toolbar: HTMLElement | null;
	shell: { current: HTMLDivElement | null };
	children: ReactNode;
}) {
	const element = useRef<HTMLDivElement>(null);
	const hasSaveError = useStore(editorStore, (state) => !!state.saveError);
	useLayoutEffect(() => {
		const container = element.current;
		if (!container || (!notice && !hasSaveError)) return;
		const surfaces = Array.from(container.children);
		let frame = 0;
		const viewport = window.visualViewport;
		const place = () => {
			const top = viewport?.offsetTop ?? 0;
			const height = viewport?.height ?? window.innerHeight;
			const bottom = top + height;
			const toolbarBounds = toolbar?.getBoundingClientRect();
			const dock =
				toolbarBounds &&
				toolbarBounds.top < bottom &&
				toolbarBounds.bottom > top &&
				surfaces.some((surface) => {
					const bounds = surface.getBoundingClientRect();
					return (
						bounds.left < toolbarBounds.right + dockGap &&
						bounds.right > toolbarBounds.left - dockGap
					);
				})
					? toolbarBounds
					: undefined;
			const footer = shell.current?.querySelector(".workspace-footer")?.getBoundingClientRect();
			let edge =
				footer && footer.top > top + 72 && footer.top < bottom
					? footer.top - dockGap
					: bottom - dockGap;
			if (dock) edge = Math.min(edge, dock.top - dockGap);
			const clearance = Math.min(60, height * 0.2);
			// If there is little space above a visible dock, use the gap below it.
			let start = top + clearance;
			if (dock && edge - start < 72 && bottom - dock.bottom >= 84) {
				start = dock.bottom + dockGap;
				edge = bottom - dockGap;
			}
			container.style.setProperty("--notice-edge", `${Math.max(0, window.innerHeight - edge)}px`);
			container.style.setProperty("--notice-room", `${Math.max(0, edge - start)}px`);
		};
		const schedule = () => {
			if (!frame)
				frame = window.requestAnimationFrame(() => {
					frame = 0;
					place();
				});
		};
		const observer = new ResizeObserver(schedule);
		if (toolbar) observer.observe(toolbar);
		if (shell.current) observer.observe(shell.current);
		for (const surface of surfaces) observer.observe(surface);
		window.addEventListener("resize", schedule);
		window.addEventListener("scroll", schedule, { passive: true, capture: true });
		viewport?.addEventListener("resize", schedule);
		viewport?.addEventListener("scroll", schedule);
		place();
		return () => {
			observer.disconnect();
			window.cancelAnimationFrame(frame);
			window.removeEventListener("resize", schedule);
			window.removeEventListener("scroll", schedule, true);
			viewport?.removeEventListener("resize", schedule);
			viewport?.removeEventListener("scroll", schedule);
		};
	}, [notice, hasSaveError, toolbar, shell]);

	return (
		<div
			ref={element}
			className="workspace-notices pointer-events-none fixed z-20 flex flex-col gap-2"
			data-print-hide="true"
		>
			{children}
			{notice && <Notice notice={notice} dismiss={dismiss} onError={onError} />}
		</div>
	);
}
