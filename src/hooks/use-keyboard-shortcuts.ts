import { useEffect, useEffectEvent } from "react";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

export function useKeyboardShortcuts({
	print,
	ready,
	canPrint,
}: {
	print: () => void;
	ready: boolean;
	canPrint: boolean;
}) {
	const handleShortcut = useEffectEvent((event: KeyboardEvent) => {
		if (
			!ready ||
			event.defaultPrevented ||
			event.isComposing ||
			event.altKey ||
			!(event.metaKey || event.ctrlKey)
		) {
			return;
		}
		const editor = editorStore.getState();
		if (
			editor.isTransitioning ||
			uiStore.getState().overlay ||
			document.querySelector('[data-editor-drag][aria-pressed="true"]')
		)
			return;

		const key = event.key.toLowerCase();
		if (key === "p" && !event.shiftKey && document.querySelector('[data-resume-sheet="true"]')) {
			event.preventDefault();
			if (canPrint) print();
			return;
		}

		const target = event.target;
		if (
			target instanceof HTMLElement &&
			(target.isContentEditable || target.closest("input, textarea, select, [role=textbox]"))
		) {
			return;
		}
		if (!editor.metadata) return;
		if (key === "z" || (key === "y" && !event.shiftKey)) {
			event.preventDefault();
			if (key === "y" || event.shiftKey) editor.redo();
			else editor.undo();
		}
	});

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => handleShortcut(event);
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);
}
