export function observeOfflineApp(notify: (notice: { message: string; detail?: string }) => void) {
	if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
	const { serviceWorker } = navigator;
	let receivedControl = !!serviceWorker.controller;
	let stopped = false;
	let stopUpdates: (() => void) | undefined;

	function onControl() {
		if (receivedControl || !serviceWorker.controller) return;
		receivedControl = true;
		notify({ message: "Pahina is ready to use offline." });
	}

	serviceWorker.addEventListener("controllerchange", onControl);
	void serviceWorker
		.register("/sw.js", { updateViaCache: "none" })
		.then((registration) => {
			if (stopped) return;
			let installing: ServiceWorker | null = null;
			let announced: ServiceWorker | null = null;
			function announceUpdate() {
				const waiting = registration.waiting;
				if (!waiting || !registration.active || waiting === announced) return;
				announced = waiting;
				notify({
					message: "Pahina update ready",
					detail: "Close all Pahina tabs and windows, then reopen the app to update.",
				});
			}
			function watchInstall() {
				installing?.removeEventListener("statechange", announceUpdate);
				installing = registration.installing;
				installing?.addEventListener("statechange", announceUpdate);
				announceUpdate();
			}
			registration.addEventListener("updatefound", watchInstall);
			watchInstall();
			stopUpdates = () => {
				registration.removeEventListener("updatefound", watchInstall);
				installing?.removeEventListener("statechange", announceUpdate);
			};
		})
		.catch(() => {
			// Keep the online workspace usable if offline setup is unavailable.
		});

	return () => {
		stopped = true;
		serviceWorker.removeEventListener("controllerchange", onControl);
		stopUpdates?.();
	};
}
