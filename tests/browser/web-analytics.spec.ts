import { expect, test, type Page } from "@playwright/test";
import type { BeforeSendEvent } from "@vercel/analytics";

const production = "https://pahina-app.vercel.app";
const preview = "https://pahina-preview.vercel.app";
const analyticsScript = "/_vercel/insights/script.js";

test.afterEach(async ({ page }) => {
	await page.unrouteAll({ behavior: "wait" });
});

async function serveBuildAtVercelOrigins(page: Page, baseURL: string) {
	let scriptRequests = 0;
	await page.route(
		(url) => url.origin === production || url.origin === preview,
		async (route) => {
			const url = new URL(route.request().url());
			if (url.pathname === analyticsScript) {
				scriptRequests++;
				await route.fulfill({ contentType: "text/javascript", body: "" });
				return;
			}
			const response = await page.request.get(new URL(url.pathname, baseURL).href);
			await route.fulfill({ response });
		},
	);
	return () => scriptRequests;
}

test("queues one canonical page view for a production homepage opening", async ({
	page,
	baseURL,
}) => {
	const scriptRequests = await serveBuildAtVercelOrigins(page, baseURL!);
	await page.goto(`${production}/?utm_source=fixture#/`);
	await expect(page.locator("#resume-heading")).toBeVisible();
	await expect(page.locator(`script[src="${analyticsScript}"]`)).toHaveAttribute(
		"data-disable-auto-track",
		"1",
	);
	await expect.poll(scriptRequests).toBe(1);
	const payload = await page.evaluate(() => {
		const queue = window.vaq ?? [];
		const beforeSend = queue.find(([name]) => name === "beforeSend")?.[1] as (
			event: BeforeSendEvent,
		) => BeforeSendEvent | null;
		return {
			pageViews: queue.filter(([name]) => name === "pageview"),
			page: beforeSend({ type: "pageview", url: location.href }),
			custom: beforeSend({ type: "event", url: location.href }),
		};
	});
	expect(payload).toEqual({
		pageViews: [["pageview", { route: "/", path: "/" }]],
		page: { type: "pageview", url: `${production}/` },
		custom: null,
	});

	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("list", { name: "Saved resumes" }).getByRole("link").click();
	await expect(page.locator("#resume-heading")).toBeVisible();
	expect(
		await page.evaluate(() => window.vaq?.filter(([name]) => name === "pageview").length),
	).toBe(1);

	await page.reload();
	await expect(page.locator("#resume-heading")).toBeVisible();
	await expect(page.locator(`script[src="${analyticsScript}"]`)).toHaveCount(0);
	expect(scriptRequests()).toBe(1);
});

test("skips recovery pages, previews, and root loads with a detailed referrer", async ({
	page,
	baseURL,
}) => {
	const scriptRequests = await serveBuildAtVercelOrigins(page, baseURL!);
	await page.goto(`${production}/#/unknown-route`);
	await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
	await page.goto(`${production}/404.html`);
	await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
	await page.goto(`${preview}/`);
	await expect(page.locator("#resume-heading")).toBeVisible();

	await page.addInitScript(() => {
		Object.defineProperty(document, "referrer", {
			value: "https://example.com/profile?draft=fixture",
		});
	});
	await page.goto(`${production}/`);
	await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
	await expect(page.locator(`script[src="${analyticsScript}"]`)).toHaveCount(0);
	expect(scriptRequests()).toBe(0);
});

test("skips the analytics request when local storage cannot open", async ({ page, baseURL }) => {
	const scriptRequests = await serveBuildAtVercelOrigins(page, baseURL!);
	await page.addInitScript(() => {
		IDBFactory.prototype.open = () => {
			throw new DOMException("Test storage unavailable", "SecurityError");
		};
	});
	await page.goto(`${production}/`);
	await expect(page.getByRole("heading", { name: "Couldn’t open local storage" })).toBeVisible();
	await expect(page.locator(`script[src="${analyticsScript}"]`)).toHaveCount(0);
	expect(scriptRequests()).toBe(0);
});
