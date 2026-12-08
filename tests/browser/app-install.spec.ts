import { expect, test, type Page } from "@playwright/test";

async function offerNativeInstall(page: Page, outcome: "accepted" | "dismissed") {
	await page.evaluate((choice) => {
		const event = new Event("beforeinstallprompt", { cancelable: true });
		Object.defineProperties(event, {
			prompt: {
				value: async () => {
					performance.mark("native-install-prompt");
				},
			},
			userChoice: { value: Promise.resolve({ outcome: choice }) },
		});
		window.dispatchEvent(event);
	}, outcome);
}

function simulateAppleInstallEvents() {
	window.addEventListener(
		"beforeinstallprompt",
		(event) => {
			if (!event.isTrusted) return;
			event.preventDefault();
			event.stopImmediatePropagation();
		},
		{ capture: true },
	);
}

test("offers native installation on request and hides it after acceptance", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
	const install = page.getByRole("button", { name: "Install Pahina" });
	await offerNativeInstall(page, "accepted");
	await expect(
		page.getByRole("contentinfo").getByRole("button", { name: "Install Pahina" }),
	).toBeVisible();
	const prompted = () =>
		page.evaluate(() => performance.getEntriesByName("native-install-prompt").length);
	expect(await prompted()).toBe(0);
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await expect(
		page.getByRole("contentinfo").getByRole("button", { name: "Install Pahina" }),
	).toBeVisible();
	await expect(
		page.getByRole("banner").getByRole("button", { name: "Install Pahina" }),
	).toHaveCount(0);
	await install.click();
	await expect(install).toHaveCount(0);
	expect(await prompted()).toBe(1);
	await offerNativeInstall(page, "accepted");
	await expect(install).toHaveCount(0);
});

test("consumes a dismissed prompt and respects installation through the browser", async ({
	page,
}) => {
	await page.goto("/");
	await offerNativeInstall(page, "dismissed");
	const install = page.getByRole("button", { name: "Install Pahina" });
	await install.click();
	await expect(install).toHaveCount(0);
	await offerNativeInstall(page, "accepted");
	await expect(install).toBeVisible();
	await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
	await expect(install).toHaveCount(0);
	expect(
		await page.evaluate(() => performance.getEntriesByName("native-install-prompt").length),
	).toBe(1);
});

test.describe("Android launcher confirmation", () => {
	test.use({
		userAgent:
			"Mozilla/5.0 (Linux; Android 14; Pixel 4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
	});

	test("keeps installation reachable until Pahina opens in standalone mode", async ({
		context,
		page,
	}) => {
		await page.goto("/");
		await offerNativeInstall(page, "accepted");
		const install = page.getByRole("button", { name: "Install Pahina", exact: true });
		await install.click();
		await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
		const guide = page.getByRole("dialog", { name: "Add Pahina to your Home Screen" });
		await expect(guide).toHaveCount(0);
		await expect(install).toBeFocused();
		await install.click();
		await expect(guide.getByText("Open Chrome’s menu", { exact: true })).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(install).toBeFocused();

		await offerNativeInstall(page, "accepted");
		await install.click();
		expect(
			await page.evaluate(() => performance.getEntriesByName("native-install-prompt").length),
		).toBe(2);

		const standalone = await context.newPage();
		await standalone.addInitScript(() => {
			const original = window.matchMedia.bind(window);
			window.matchMedia = (query) => {
				const media = original(query);
				if (query === "(display-mode: standalone)") {
					Object.defineProperty(media, "matches", { value: true });
				}
				return media;
			};
		});
		await standalone.goto("/");
		await expect(install).toHaveCount(0);
		await expect(standalone.getByRole("button", { name: "Install Pahina" })).toHaveCount(0);
	});
});

test.describe("iPhone install help", () => {
	test.use({
		viewport: { width: 320, height: 720 },
		hasTouch: true,
		isMobile: true,
		userAgent:
			"Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1",
	});

	test.beforeEach(async ({ context }) => {
		await context.addInitScript(simulateAppleInstallEvents);
	});

	test("shows Home Screen steps and a backup after a tap, and remembers manual confirmation", async ({
		page,
	}) => {
		await page.goto("/");
		const install = page.getByRole("button", { name: "Install Pahina" });
		const dialog = page.getByRole("dialog", { name: "Add Pahina to your Home Screen" });
		await expect(install).toBeVisible();
		await expect(dialog).toHaveCount(0);
		await install.click();
		await expect(dialog.getByRole("heading")).toBeFocused();
		await expect(dialog.getByText("Open Share", { exact: true })).toBeVisible();
		await expect(dialog.getByText("Choose Add to Home Screen", { exact: true })).toBeVisible();
		await expect(dialog.getByText(/Turn on Open as Web App/u)).toBeVisible();
		await expect.poll(async () => (await dialog.boundingBox())?.width).toBe(320);
		await expect(dialog.getByRole("button", { name: "I’ve added it" })).toBeInViewport({
			ratio: 1,
		});
		await page.keyboard.press("Escape");
		await expect(install).toBeFocused();

		await page.getByRole("link", { name: "Library", exact: true }).click();
		await install.click();
		await dialog.getByText("Bring your saved resumes", { exact: true }).click();
		const download = page.waitForEvent("download");
		await dialog.getByRole("button", { name: "Export backup", exact: true }).click();
		expect((await download).suggestedFilename()).toMatch(/\.json$/u);
		await dialog.getByRole("button", { name: "I’ve added it" }).click();
		await expect(install).toHaveCount(0);
		await expect(page.locator("#workspace-main")).toBeFocused();
		await page.reload();
		await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
		await expect(install).toHaveCount(0);
	});

	test("keeps install controls out of the Home Screen app", async ({ page }) => {
		await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
		await page.goto("/");
		await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
		await offerNativeInstall(page, "accepted");
		await expect(page.getByRole("button", { name: "Install Pahina" })).toHaveCount(0);
		await page.getByRole("link", { name: "Library", exact: true }).click();
		await expect(page.getByRole("button", { name: "Install Pahina" })).toHaveCount(0);
	});
});

test("shows Dock instructions in Safari on Mac", async ({ browser, baseURL }) => {
	const context = await browser.newContext({
		baseURL,
		serviceWorkers: "block",
		userAgent:
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15",
	});
	try {
		await context.addInitScript(simulateAppleInstallEvents);
		await context.addInitScript(() => {
			Object.defineProperty(navigator, "platform", { value: "MacIntel" });
			Object.defineProperty(navigator, "maxTouchPoints", { value: 0 });
		});
		const page = await context.newPage();
		await page.goto("/");
		await page.getByRole("button", { name: "Install Pahina" }).click();
		const dialog = page.getByRole("dialog", { name: "Add Pahina to your Dock" });
		await expect(dialog.getByText("Choose File → Add to Dock", { exact: true })).toBeVisible();
	} finally {
		await context.close();
	}
});
