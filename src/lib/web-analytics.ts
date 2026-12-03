const productionOrigin = "https://pahina-app.vercel.app";
const publicUrl = `${productionOrigin}/`;

// Capture the entry before the hash router can redirect a first visit to the sample.
const publicEntry =
	import.meta.env.PROD &&
	globalThis.location?.origin === productionOrigin &&
	location.pathname === "/" &&
	(location.hash === "" || location.hash === "#/");

let queued = false;

export function trackPublicEntry(): void {
	if (!publicEntry || queued) return;
	// Some incoming links allow full referrer URLs. Collect only origin-level referrers.
	const referrer = document.referrer;
	if (referrer && referrer !== `${new URL(referrer).origin}/`) return;

	queued = true;
	void import("@vercel/analytics")
		.then(({ inject, pageview }) => {
			inject({
				mode: "production",
				disableAutoTrack: true,
				beforeSend: (event) =>
					event.type === "pageview" ? { type: "pageview", url: publicUrl } : null,
			});
			pageview({ route: "/", path: "/" });
		})
		.catch(() => {
			// Analytics is optional for opening the local workspace.
		});
}
