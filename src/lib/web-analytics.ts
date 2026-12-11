import type { ResumeDownloadFormat } from "@/lib/exporters/resume-download";

const productionOrigin = "https://pahina-app.vercel.app";
const publicUrl = `${productionOrigin}/`;
const postHogHosts = {
	us: "https://us.i.posthog.com",
	eu: "https://eu.i.posthog.com",
} as const;

type DocumentSource = "resume_editor" | "cover_letter";
type DownloadSource = DocumentSource | "library" | "workspace_backup";
type ExportEvent =
	| {
			event: "download_started";
			properties: {
				format: ResumeDownloadFormat | "json";
				source: DownloadSource;
				container: "file" | "zip";
			};
	  }
	| { event: "print_requested"; properties: { source: DocumentSource } };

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

function captureExport({ event, properties }: ExportEvent): void {
	if (!import.meta.env.PROD || globalThis.location?.origin !== productionOrigin) return;
	const key: string | undefined = import.meta.env.VITE_POSTHOG_KEY?.trim();
	const region: string = import.meta.env.VITE_POSTHOG_REGION?.trim() || "us";
	if (!key || (region !== "us" && region !== "eu")) return;

	const browser = navigator as Navigator & { globalPrivacyControl?: boolean };
	if (!browser.onLine || browser.globalPrivacyControl || browser.doNotTrack === "1") return;

	try {
		void fetch(`${postHogHosts[region]}/i/v0/e/`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				api_key: key,
				event,
				distinct_id: crypto.randomUUID(),
				properties: {
					...properties,
					app: "pahina",
					$process_person_profile: false,
					$geoip_disable: true,
				},
			}),
			credentials: "omit",
			referrerPolicy: "no-referrer",
			redirect: "error",
			keepalive: true,
		}).catch(() => {
			// Analytics delivery must not delay or interrupt exports.
		});
	} catch {
		// The browser may block the request before returning a promise.
	}
}

export function trackDownload(
	format: ResumeDownloadFormat | "json",
	source: DownloadSource,
	container: "file" | "zip" = "file",
): void {
	captureExport({ event: "download_started", properties: { format, source, container } });
}

export function trackPrint(source: DocumentSource): void {
	captureExport({ event: "print_requested", properties: { source } });
}
