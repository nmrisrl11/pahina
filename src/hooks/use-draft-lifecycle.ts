import { useEffect } from "react";
import { editorStore } from "@/stores/editor-store";

export function useDraftLifecycle() {
	useEffect(() => {
		function flush() {
			const editor = editorStore.getState();
			if (editor.saveStatus === "saving") {
				// The editor retains and reports a draft if this attempt fails.
				void editor.flush().catch(() => {});
			}
		}
		function onVisibilityChange() {
			if (document.visibilityState === "hidden") flush();
		}
		function onBeforeUnload(event: BeforeUnloadEvent) {
			event.preventDefault();
			event.returnValue = true;
		}
		let guarding = false;
		function syncUnloadGuard({ saveStatus }: ReturnType<typeof editorStore.getState>) {
			const unsaved = saveStatus === "saving" || saveStatus === "error";
			if (unsaved === guarding) return;
			guarding = unsaved;
			if (unsaved) window.addEventListener("beforeunload", onBeforeUnload);
			else window.removeEventListener("beforeunload", onBeforeUnload);
		}

		syncUnloadGuard(editorStore.getState());
		const unsubscribe = editorStore.subscribe(syncUnloadGuard);
		document.addEventListener("visibilitychange", onVisibilityChange);
		window.addEventListener("pagehide", flush);
		return () => {
			unsubscribe();
			document.removeEventListener("visibilitychange", onVisibilityChange);
			window.removeEventListener("pagehide", flush);
			if (guarding) window.removeEventListener("beforeunload", onBeforeUnload);
		};
	}, []);
}
