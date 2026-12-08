import { createStore } from "zustand/vanilla";

export type InstallMethod = "native" | "android" | "ios" | "mac";

interface InstallPrompt extends Event {
	prompt(): Promise<unknown>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export const appInstallStore = createStore<{
	method: InstallMethod | null;
	prompting: boolean;
}>(() => ({ method: null, prompting: false }));

const manualInstallKey = "pahina:manual-install:v1";
let nativePrompt: InstallPrompt | undefined;
let onNativeInstallAccepted = () => {};
let updateAvailability = () => {};
let manualInstallConfirmed = false;

function manualMethod(): "ios" | "mac" | null {
	const { userAgent, platform, maxTouchPoints } = navigator;
	if (/iPhone|iPad|iPod/u.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1)) {
		return "ios";
	}
	const safari = /Version\/(\d+)(?:\.\d+)* Safari\//u.exec(userAgent);
	return platform.startsWith("Mac") && safari && Number(safari[1]) >= 17 ? "mac" : null;
}

function readManualInstall() {
	try {
		manualInstallConfirmed ||= localStorage.getItem(manualInstallKey) === "1";
	} catch {
		// The confirmation still works for the current page if storage is unavailable.
	}
}

export function initializeAppInstall() {
	if (!import.meta.env.PROD || !window.isSecureContext) return;

	const standalone = window.matchMedia("(display-mode: standalone)");
	const manual = manualMethod();
	const android = /Android/u.test(navigator.userAgent);
	let installed = false;
	let androidInstallAccepted = false;
	const channel =
		typeof BroadcastChannel === "function" ? new BroadcastChannel("pahina:app-install") : null;
	const refresh = () => {
		const iosStandalone = "standalone" in navigator && navigator.standalone === true;
		const method =
			installed || standalone.matches || iosStandalone
				? null
				: nativePrompt
					? "native"
					: manualInstallConfirmed
						? null
						: androidInstallAccepted
							? "android"
							: manual;
		appInstallStore.setState({ method });
	};
	const hideInstalled = () => {
		installed = true;
		nativePrompt = undefined;
		refresh();
	};
	updateAvailability = refresh;
	const confirmInstalled = () => {
		if (installed) return;
		hideInstalled();
		channel?.postMessage("installed");
	};
	onNativeInstallAccepted = () => {
		if (!android) {
			confirmInstalled();
			return;
		}
		if (installed) return;
		// Chrome can report acceptance before the Android launcher asks the user to add it.
		androidInstallAccepted = true;
		nativePrompt = undefined;
		refresh();
	};
	channel?.addEventListener("message", (event) => {
		if (event.data === "installed") hideInstalled();
	});
	window.addEventListener("beforeinstallprompt", (event) => {
		event.preventDefault();
		if (installed) return;
		nativePrompt = event as InstallPrompt;
		refresh();
	});
	window.addEventListener("appinstalled", onNativeInstallAccepted);
	window.addEventListener("pageshow", () => {
		readManualInstall();
		refresh();
	});
	window.addEventListener("storage", (event) => {
		if (event.key !== manualInstallKey) return;
		manualInstallConfirmed = event.newValue === "1";
		refresh();
	});
	const onDisplayModeChange = () => {
		if (android && standalone.matches) confirmInstalled();
		else refresh();
	};
	standalone.addEventListener("change", onDisplayModeChange);
	readManualInstall();
	onDisplayModeChange();
}

export async function promptAppInstall() {
	const prompt = nativePrompt;
	if (!prompt || appInstallStore.getState().prompting) return;
	appInstallStore.setState({ prompting: true });
	try {
		await prompt.prompt();
		if ((await prompt.userChoice).outcome === "accepted") onNativeInstallAccepted();
	} finally {
		if (nativePrompt === prompt) nativePrompt = undefined;
		appInstallStore.setState({ prompting: false });
		updateAvailability();
	}
}

export function confirmManualInstall() {
	manualInstallConfirmed = true;
	try {
		localStorage.setItem(manualInstallKey, "1");
	} catch {
		// Suppress the action for the current page even when storage is unavailable.
	}
	updateAvailability();
}
