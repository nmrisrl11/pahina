import { useSyncExternalStore } from "react";

// Match the workspace's Tailwind lg breakpoint.
const query = "(min-width: 64rem)";

function subscribe(notify: () => void) {
	const media = window.matchMedia(query);
	media.addEventListener("change", notify);
	return () => media.removeEventListener("change", notify);
}

const isWide = () => window.matchMedia(query).matches;
const serverSnapshot = () => false;

export function useWideWorkspace() {
	return useSyncExternalStore(subscribe, isWide, serverSnapshot);
}
