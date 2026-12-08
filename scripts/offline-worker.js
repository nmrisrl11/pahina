/* global offlineBuild */

const { version, shell, assets, precache } = offlineBuild;
const cachePrefix = "pahina-offline-";
const cacheName = cachePrefix + version;
const runtimeCacheName = "pahina-on-demand-assets";
const corePaths = new Set(precache);
const cacheable = new Set([...assets, ...precache]);

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches.open(cacheName).then((cache) =>
			cache.addAll(
				precache.map(
					(path) =>
						new Request(path, {
							cache: path.startsWith("/assets/") ? "default" : "reload",
						}),
				),
			),
		),
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			// Let older windows finish with their own release before deleting its cache.
			const names = await caches.keys();
			await Promise.all(
				names
					.filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
					.map((name) => caches.delete(name)),
			);
			if (names.includes(runtimeCacheName)) {
				const onDemand = await caches.open(runtimeCacheName);
				const requests = await onDemand.keys();
				await Promise.all(
					requests
						.filter(({ url }) => !cacheable.has(new URL(url).pathname))
						.map((request) => onDemand.delete(request)),
				);
			}
			await self.clients.claim();
		})(),
	);
});

async function serveAsset(event, path) {
	const request = event.request;
	let cache;
	try {
		cache = await caches.open(corePaths.has(path) ? cacheName : runtimeCacheName);
		// Precached assets are the same files regardless of Origin and encoding headers.
		const cached = await cache.match(request.url, { ignoreVary: true });
		if (cached) return cached;
	} catch {
		// Storage failures must still allow requests to reach the network.
	}
	const response = await fetch(request);
	if (cache && response.status === 200 && !response.redirected) {
		event.waitUntil(cache.put(request, response.clone()).catch(() => undefined));
	}
	return response;
}

self.addEventListener("fetch", (event) => {
	const { request } = event;
	if (request.method !== "GET") return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;
	if (request.mode === "navigate" && (url.pathname === "/" || url.pathname === "/index.html")) {
		// The shell and cached modules come from the same release.
		event.respondWith(
			new Response(shell, {
				headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
			}),
		);
	} else if (!url.search && !request.headers.has("Range") && cacheable.has(url.pathname)) {
		event.respondWith(serveAsset(event, url.pathname));
	}
});
