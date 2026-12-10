import { expect, test } from "@playwright/test";
import { createBlankResume } from "../../src/data/sample-resume";

function holdRequest() {
	let release!: () => void;
	const ready = new Promise<void>((resolve) => {
		release = resolve;
	});
	return { ready, release };
}

test.describe("homepage HTML without JavaScript", () => {
	test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });

	test("shows product copy and describes the site and app on the canonical homepage", async ({
		page,
	}) => {
		const response = await page.goto("/");
		expect(response?.status()).toBe(200);
		await expect(page).toHaveTitle("Pahina — ATS-Friendly Resume Builder");
		const intro = page.getByRole("main");
		await expect(intro.getByRole("heading", { name: "Pahina" })).toBeVisible();
		await expect(intro.getByText(/free ATS-friendly resume builder/u)).toBeVisible();
		await expect(intro.getByText(/download your resume as PDF/u)).toBeVisible();
		await expect(page.locator("#startup-screen")).toBeHidden();

		const canonical = "https://pahina-app.vercel.app/";
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
		const metadata = JSON.parse(
			(await page.locator('script[type="application/ld+json"]').textContent()) ?? "",
		);
		expect(metadata).toMatchObject({
			"@context": "https://schema.org",
			"@graph": [
				{ "@type": "WebSite", name: "Pahina", url: canonical },
				{ "@type": "WebApplication", name: "Pahina", url: canonical, offers: { price: 0 } },
			],
		});
	});
});

test("keeps the body aligned while the startup intro is mounted", async ({ page }) => {
	const app = holdRequest();
	await page.route(/\/assets\/app-[^/]+\.js$/u, async (route) => {
		await app.ready;
		await route.continue();
	});
	try {
		await page.goto("/", { waitUntil: "commit" });
		await expect(page.locator(".startup-intro")).toHaveCSS("padding-top", "48px");
		expect(await page.locator("body").evaluate((body) => body.getBoundingClientRect().top)).toBe(0);
	} finally {
		app.release();
	}
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
});

test("keeps homepage product copy visible when opening the sample and Library", async ({
	page,
}) => {
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
	const productCopy = page.getByRole("contentinfo").getByText(/free ATS-friendly resume builder/u);
	await expect(productCopy).toBeVisible();
	await expect(page.locator(".startup-intro")).toHaveCount(0);

	const sampleUrl = page.url();
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
	await expect(productCopy).toBeVisible();
	await page.goto(sampleUrl);
	await expect(page.getByRole("textbox", { name: "Full name", exact: true })).toBeVisible();
});

test("reloads the editor when a lazy chunk is missing", async ({ page }) => {
	const chunk = "**/assets/workspace-editor-*.js";
	await page.route(chunk, (route) => route.fulfill({ status: 404, body: "Asset unavailable" }));
	await page.goto("/");
	await expect(
		page.getByRole("heading", { name: "This part of Pahina couldn’t load" }),
	).toBeVisible();
	await page.unroute(chunk);
	await page.getByRole("button", { name: "Reload Pahina" }).click();
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
});

test("offers a reload after an export chunk fails and preserves the edited draft", async ({
	page,
}) => {
	const chunk = "**/assets/word-exporter-*.js";
	await page.route(chunk, (route) => route.fulfill({ status: 404, body: "Asset unavailable" }));
	await page.goto("/");
	const name = page.getByRole("textbox", { name: "Full name" });
	await name.fill("Draft preserved across reload");
	await page.getByRole("button", { name: "Export", exact: true }).click();
	await page.getByRole("menuitem", { name: "Word (.docx)", exact: true }).click();
	await page.unroute(chunk);
	await page.getByRole("button", { name: "Reload Pahina" }).click();
	await expect(name).toHaveValue("Draft preserved across reload");
});

test("shows export progress for a slow PDF and reports the browser handoff", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });

	const exporter = holdRequest();
	const worker = holdRequest();
	const pdfRequests: string[] = [];
	page.on("request", (request) => {
		const path = new URL(request.url()).pathname;
		if (/\/assets\/(?:pdf-exporter-|pdf\.worker-|forme_bg-)/u.test(path)) pdfRequests.push(path);
	});
	await page.route("**/assets/pdf-exporter-*.js", async (route) => {
		await exporter.ready;
		await route.continue();
	});
	await page.route("**/assets/pdf.worker-*.js", async (route) => {
		await worker.ready;
		await route.continue();
	});

	try {
		await page.goto("/");
		await page.getByRole("link", { name: "Library", exact: true }).click();
		await page.getByRole("button", { name: "New resume" }).click();
		await page
			.getByRole("dialog", { name: "New resume" })
			.getByRole("button", { name: "Original", exact: true })
			.click();
		await expect(page.getByRole("heading", { name: "Untitled resume" })).toBeVisible();
		expect(pdfRequests).toEqual([]);

		const name = page.getByRole("textbox", { name: "Full name" });
		await name.fill("Mara Reyes");
		const exportButton = page.getByRole("button", { name: "Export", exact: true });
		const buttonPosition = await exportButton.boundingBox();
		const status = page
			.locator("header")
			.getByRole("status")
			.filter({ hasText: /PDF|Download started/u });
		const download = page.waitForEvent("download", { timeout: 15_000 });
		void download.catch(() => undefined);
		await exportButton.click();
		await page.getByRole("menuitem", { name: "Download PDF", exact: true }).click();
		await expect(status).toHaveText("Preparing PDF…");
		await expect(exportButton).toHaveAttribute("aria-busy", "true");
		expect(await exportButton.boundingBox()).toEqual(buttonPosition);
		await expect(name).toBeEnabled();

		exporter.release();
		await expect(status).toHaveText("Creating PDF…");
		const track = status.locator(".export-progress-track");
		await expect(track).toBeVisible();
		expect(
			await track.evaluate((element) => getComputedStyle(element, "::before").animationName),
		).toBe("none");
		await exportButton.click();
		await expect(page.getByRole("menuitem", { name: "Download PDF", exact: true })).toBeDisabled();
		await expect(page.getByRole("menuitem", { name: "Print / save as PDF" })).toBeEnabled();
		await page.keyboard.press("Escape");

		worker.release();
		expect((await download).suggestedFilename()).toBe("Mara Reyes - Resume.pdf");
		const toast = page.locator(".workspace-notices").getByRole("status");
		await expect(toast).toContainText("Download started");
		await expect(exportButton).toHaveAttribute("aria-busy", "false");
		await expect(status).toHaveCount(0);
	} finally {
		exporter.release();
		worker.release();
	}
});

test("creates a blank or Early Career resume and switches its page style independently", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	const library = page.getByRole("link", { name: "Library", exact: true });
	await library.click();
	const starter = page.getByRole("button", { name: "New resume", exact: true });
	await starter.click();
	const picker = page.getByRole("dialog", { name: "New resume" });
	await expect(picker.getByRole("button", { name: "Early Career", exact: true })).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(picker).toBeHidden();
	await expect(starter).toBeFocused();

	const layout = page.getByRole("button", { name: "Layout", exact: true });
	const styles = page.getByRole("group", { name: "Page style", exact: true });
	await page.getByRole("button", { name: "New resume", exact: true }).click();
	await page
		.getByRole("dialog", { name: "New resume" })
		.getByRole("button", { name: "Original", exact: true })
		.click();
	await expect(page.getByRole("heading", { name: "Untitled resume", exact: true })).toBeVisible();
	await expect(picker).toHaveCount(0);
	await layout.click();
	await expect(styles.getByRole("radio", { name: "Original", exact: true })).toBeChecked();
	await page.keyboard.press("Escape");

	await library.click();
	await starter.click();
	await picker.getByRole("button", { name: "Early Career", exact: true }).click();
	const title = page.getByRole("heading", { name: "Early Career resume", exact: true });
	await expect(title).toBeFocused();
	const name = page.getByRole("textbox", { name: "Full name", exact: true });
	await expect(name).not.toBeEmpty();
	const sampleName = await name.inputValue();
	await expect(page.getByRole("textbox", { name: "Email", exact: true })).toHaveValue(
		/@example\.com$/u,
	);
	await expect(page.getByRole("note")).toContainText("Replace the sample contact details");
	await page.getByRole("tab", { name: "Preview", exact: true }).click();
	await expect(
		page
			.getByRole("article", { name: "Resume sheet" })
			.getByRole("heading", { name: sampleName, exact: true }),
	).toBeVisible();
	await page.reload();
	await expect(title).toBeVisible();
	await expect(name).toHaveValue(sampleName);
	await expect(page.getByRole("note")).toContainText("Replace the sample contact details");
	const sections = page.locator('[data-slot="accordion-trigger"]').filter({
		hasText: /^(Education|Work Experience|Leadership|Skills|Interests)$/u,
	});
	await expect(sections).toHaveText([
		"Education",
		"Work Experience",
		"Leadership",
		"Skills",
		"Interests",
	]);
	await layout.click();
	await expect(styles.getByRole("radio", { name: "Classic", exact: true })).toBeChecked();
	await styles.getByRole("radio", { name: "Original", exact: true }).click();
	await page.keyboard.press("Escape");
	await expect(sections).toHaveText([
		"Education",
		"Work Experience",
		"Leadership",
		"Skills",
		"Interests",
	]);

	await library.click();
	await starter.click();
	await picker.getByRole("button", { name: "Try a sample", exact: true }).click();
	await expect(page.getByRole("heading", { name: "Sample resume", exact: true })).toBeVisible();
	await expect(name).not.toBeEmpty();
	await library.click();
	await expect(
		page
			.getByRole("list", { name: "Saved resumes" })
			.getByRole("link", { name: /^Sample resume/u }),
	).toHaveCount(2);
});

test("guards an unsaved edit and flushes it on pagehide", async ({ page }) => {
	await page.goto("/");
	const name = page.getByRole("textbox", { name: "Full name" });
	const guarded = await name.evaluate((input: HTMLInputElement) => {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
			input,
			"Pagehide draft",
		);
		input.dispatchEvent(new InputEvent("input", { bubbles: true }));
		const event = new Event("beforeunload", { cancelable: true });
		window.dispatchEvent(event);
		window.dispatchEvent(new PageTransitionEvent("pagehide"));
		return event.defaultPrevented;
	});
	expect(guarded).toBe(true);
	await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
	expect(
		await page.evaluate(() =>
			window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
		),
	).toBe(true);
	await page.reload();
	await expect(name).toHaveValue("Pagehide draft");
});

test("renames a core section from its collapsed panel and persists undo and redo", async ({
	page,
}) => {
	await page.goto("/");
	const sheet = page.getByRole("article", { name: "Resume sheet" });
	const heading = (name: string) => sheet.getByRole("heading", { name, exact: true });
	await expect(heading("Skills")).toBeVisible();
	for (const title of ["Summary", "Work Experience", "Education"]) {
		await expect(page.getByRole("button", { name: `Section actions for ${title}` })).toBeEnabled();
	}

	await page.getByRole("button", { name: "Section actions for Skills" }).press("Enter");
	await page.getByRole("menuitem", { name: "Rename section" }).press("Enter");
	const title = page.getByRole("textbox", { name: "Section heading" });
	await expect(title).toBeFocused();
	await expect(title).toHaveValue("Skills");
	expect(await title.evaluate((input: HTMLInputElement) => input.selectionEnd)).toBe(6);
	await title.fill("Core Competencies");
	await expect(heading("Core Competencies")).toBeVisible();

	await page.getByRole("button", { name: "Undo", exact: true }).click();
	await expect(heading("Skills")).toBeVisible();
	await page.getByRole("button", { name: "Redo", exact: true }).click();
	await expect(heading("Core Competencies")).toBeVisible();
	await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
	await page.reload();
	await expect(heading("Core Competencies")).toBeVisible();
});

test.describe("first visit on mobile", () => {
	test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

	test("links the editor panels to their keyboard-operated triggers", async ({ page }) => {
		await page.goto("/");
		const contact = page.getByRole("button", { name: "Header & Contact", exact: true });
		const contactPanel = page.getByRole("region", { name: "Header & Contact", exact: true });
		await expect(contactPanel.getByRole("textbox", { name: "Full name" })).toBeVisible();
		await expect(contact).toHaveAttribute(
			"aria-controls",
			(await contactPanel.getAttribute("id"))!,
		);
		await contact.press("Space");
		await expect(contact).toHaveAttribute("aria-expanded", "false");
		await expect(contactPanel).toBeHidden();

		const summary = page.getByRole("button", { name: "Summary", exact: true });
		await contact.press("ArrowDown");
		await expect(summary).toBeFocused();
		await summary.press("Enter");
		await expect(summary).toHaveAttribute("aria-expanded", "true");
		await expect(page.getByRole("region", { name: "Summary", exact: true })).toBeVisible();
	});

	test("switches between labelled workspace panels with arrow keys", async ({ page }) => {
		await page.goto("/");
		await expect(page.getByRole("tabpanel", { name: "Edit", exact: true })).toBeVisible();
		await page.getByRole("tab", { name: "Edit", exact: true }).press("ArrowRight");
		const preview = page.getByRole("tab", { name: "Preview", exact: true });
		const panel = page.getByRole("tabpanel", { name: "Preview", exact: true });
		await expect(preview).toBeFocused();
		await expect(panel).toBeVisible();
		await expect(preview).toHaveAttribute("aria-controls", (await panel.getAttribute("id"))!);
		await expect(page.getByRole("tabpanel", { name: "Edit", exact: true })).toBeHidden();
	});

	test("fits the resume switcher to its title and keeps it usable at 200% text size", async ({
		page,
	}) => {
		await page.goto("/");
		const switcher = page.getByRole("button", { name: /^Resume switcher:/ });
		await expect(switcher).toBeVisible();
		const trailingSpace = await switcher.evaluate((button) => {
			const chevron = button.querySelector("svg");
			return button.getBoundingClientRect().right - chevron!.getBoundingClientRect().right;
		});
		expect(trailingSpace).toBeLessThanOrEqual(10);

		const longTitle = "PrincipalTechnicalProgramManagerApplication ".repeat(3).slice(0, 120);
		await page.getByRole("button", { name: "Rename active resume" }).click();
		const title = page.getByRole("textbox", { name: "Resume title" });
		await title.fill(`${longTitle}X`);
		await title.press("Enter");
		await expect(page.getByText("Use 120 characters or fewer.")).toBeVisible();
		await title.fill(longTitle);
		await title.press("Enter");
		await expect(switcher).toHaveAccessibleName(`Resume switcher: ${longTitle}`);
		await page.locator("html").evaluate((root) => {
			root.style.fontSize = "200%";
		});
		await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
		await switcher.press("Enter");
		await expect(page.getByRole("menu")).toBeVisible();
	});

	test("opens a sample and returns to the library on later visits", async ({ page }) => {
		await page.goto("/");
		await expect(page).toHaveURL(/\/#\/resume\/[\da-f-]+$/);
		const resumeUrl = page.url();
		await expect(page.getByRole("note")).toContainText("started as a sample");
		const fullName = page.getByRole("textbox", { name: "Full name" });
		const name = await fullName.inputValue();
		await page.getByRole("tab", { name: "Preview" }).click();
		await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();

		await page.getByRole("tab", { name: "Edit" }).click();
		await fullName.fill("Edited sample");
		const library = page.getByRole("link", { name: "Library", exact: true });
		await expect(library).toHaveAttribute("href", "/");
		await library.click();
		await expect(page).toHaveURL("/");
		const resumes = page.getByRole("list", { name: "Saved resumes" });
		await expect(resumes.getByRole("link")).toHaveCount(1);
		await expect(resumes.getByRole("link")).toBeFocused();

		await page.addInitScript(() => {
			new MutationObserver(() => {
				const main = document.querySelector(".resume-library");
				if (main && main.getAttribute("aria-busy") !== "true" && !main.querySelector("ul")) {
					document.documentElement.dataset.renderedWithoutResumes = "";
				}
			}).observe(document, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: ["aria-busy"],
			});
		});
		await page.reload();
		await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
		await expect(resumes.getByRole("link")).toHaveAttribute("href", new URL(resumeUrl).hash);
		await expect(page.locator("html")).not.toHaveAttribute("data-rendered-without-resumes");
		await resumes.getByRole("link").click();
		await expect(fullName).toHaveValue("Edited sample");
	});

	test("keeps the installed workspace in place while menus and popovers open", async ({ page }) => {
		await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
		await page.goto("/");
		const header = page.locator(".workspace-toolbar");
		const statusBar = page.locator(".ios-status-bar");
		const root = page.locator("#root");

		async function checkViewport() {
			const bar = (await statusBar.boundingBox())!;
			expect((await root.boundingBox())!.y).toBeCloseTo(bar.height);
			expect((await header.boundingBox())!.y).toBeCloseTo(bar.height);
			expect(await page.evaluate(() => scrollY)).toBe(0);
		}

		await expect(header).toBeVisible();
		await checkViewport();
		await page.getByRole("button", { name: "Layout" }).tap();
		await expect(page.getByRole("dialog", { name: "Page layout" })).toBeVisible();
		await checkViewport();
		await page.keyboard.press("Escape");
		await expect(page.getByRole("dialog", { name: "Page layout" })).toBeHidden();
		await page.getByRole("button", { name: "Export" }).tap();
		await expect(page.getByRole("menu")).toBeVisible();
		await checkViewport();
		await page.keyboard.press("Escape");
		await expect(page.getByRole("menu")).toBeHidden();
		await page.getByRole("link", { name: "Library", exact: true }).tap();
		await page.getByRole("button", { name: "Actions for Sample resume" }).tap();
		await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
		await checkViewport();
		await page.getByRole("menuitem", { name: "Rename" }).tap();
		await expect(page.getByRole("dialog", { name: "Rename resume" })).toBeVisible();
		await checkViewport();
	});

	test("keeps scrolling content below the installed iPhone status bar", async ({ page }) => {
		await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
		await page.goto("/");
		const library = page.getByRole("link", { name: "Library", exact: true });
		await expect(library).toBeVisible();

		const statusBar = page.locator(".ios-status-bar");
		const workspace = page.locator("#root");
		await expect(statusBar).toBeVisible();
		const bar = (await statusBar.boundingBox())!;
		expect((await library.boundingBox())!.y).toBeGreaterThanOrEqual(bar.height);
		await workspace.evaluate((element) => (element.scrollTop = element.scrollHeight));
		expect(await workspace.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
		expect(await page.evaluate(() => window.scrollY)).toBe(0);
		expect(
			await statusBar.evaluate((element) => document.elementFromPoint(20, 10) === element),
		).toBe(true);

		await library.click();
		await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
		const backup = page.getByRole("button", { name: "Backup", exact: true });
		expect((await backup.boundingBox())!.y).toBeGreaterThanOrEqual(bar.height);
	});

	test("keeps touch reordering vertical when a finger drifts out of the list", async ({
		page,
		context,
	}) => {
		await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
		await page.goto("/");
		await page.getByRole("button", { name: "Header & Contact", exact: true }).click();
		await page.getByRole("button", { name: "Work Experience", exact: true }).click();
		const roles = page.getByRole("list", { name: "Role items" });
		const handles = roles.getByRole("button", { name: /^Reorder / });
		await handles.nth(1).scrollIntoViewIfNeeded();
		const label = (await handles.first().getAttribute("aria-label"))!;
		const dragged = roles.getByRole("button", { name: label, exact: true });
		const from = (await dragged.boundingBox())!;
		const to = (await handles.nth(1).boundingBox())!;
		const x = from.x + from.width / 2;
		const y = from.y + from.height / 2;
		const touch = await context.newCDPSession(page);
		await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
		await touch.send("Input.dispatchTouchEvent", {
			type: "touchMove",
			touchPoints: [{ x: x + 20, y }],
		});
		await expect(dragged).not.toHaveAttribute("aria-pressed", "true");
		await touch.send("Input.dispatchTouchEvent", {
			type: "touchMove",
			touchPoints: [{ x, y: y + 12 }],
		});
		await expect(dragged).toHaveAttribute("aria-pressed", "true");
		await touch.send("Input.dispatchTouchEvent", {
			type: "touchMove",
			touchPoints: [{ x: 388, y: to.y + to.height / 2 }],
		});
		await expect.poll(async () => (await dragged.boundingBox())!.y).toBeGreaterThan(from.y + 20);
		expect((await dragged.boundingBox())!.x).toBeCloseTo(from.x);
		await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
		await expect(handles.nth(1)).toHaveAttribute("aria-label", label);

		await dragged.press("Space");
		const announcements = page.locator('[id^="DndLiveRegion"]');
		await expect(announcements).toContainText("Position 2 of 2.");
		await dragged.press("ArrowUp");
		await expect(announcements).toContainText("Position 1 of 2.");
		await dragged.press("Space");
		await expect(handles.first()).toHaveAttribute("aria-label", label);
	});
});

test("keeps the normal Tab order on direct resume visits and reloads", async ({
	page,
	context,
}) => {
	await page.goto("/");
	const title = page.locator("#resume-heading");
	await expect(title).toBeVisible();
	const resumeUrl = page.url();
	await page.getByRole("link", { name: "Library", exact: true }).click();
	await page.getByRole("list", { name: "Saved resumes" }).getByRole("link").press("Enter");
	await expect(title).toBeFocused();

	await page.reload();
	await expect(title).toBeVisible();
	await page.keyboard.press("Tab");
	await expect(page.getByRole("link", { name: "Skip to workspace" })).toBeFocused();

	await page.getByRole("link", { name: "Library", exact: true }).press("Enter");
	await expect(page).toHaveURL("/");
	await page.evaluate(() => history.back());
	await expect(title).toBeFocused();

	const direct = await context.newPage();
	await direct.goto(resumeUrl);
	await expect(direct.locator("#resume-heading")).toBeVisible();
	await direct.keyboard.press("Tab");
	await expect(direct.getByRole("link", { name: "Skip to workspace" })).toBeFocused();
});

test("returns from a missing resume to the canonical Library address", async ({ page }) => {
	await page.goto("/#/resume/12345678-1234-4234-8234-123456789abc");
	await expect(page.getByRole("heading", { name: "Resume not found" })).toBeVisible();
	const library = page.getByRole("link", { name: "Library", exact: true });
	await expect(library).toHaveAttribute("href", "/");
	await library.click();
	await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
	await expect(page).toHaveURL("/");
});

test("searches and sorts resumes without losing the Library view on return", async ({ page }) => {
	await page.goto("/");
	const library = page.getByRole("link", { name: "Library", exact: true });
	const rows = page.getByRole("list", { name: "Saved resumes" }).getByRole("link");
	await library.click();
	await page.getByRole("button", { name: "Actions for Sample resume" }).click();
	await page.getByRole("menuitem", { name: "Rename" }).click();
	await page.getByRole("textbox", { name: "Resume title" }).fill("Alpha application");
	await page.getByRole("button", { name: "Save title" }).click();
	await expect(rows.first()).toContainText("Alpha application");

	await page.getByRole("button", { name: "New resume" }).click();
	await page
		.getByRole("dialog", { name: "New resume" })
		.getByRole("button", { name: "Original", exact: true })
		.click();
	await library.click();
	await expect(rows.first()).toContainText("Untitled resume");
	await page.getByRole("button", { name: "Sort resumes, Last edited" }).press("Enter");
	await page.getByRole("menuitemradio", { name: "Title A–Z" }).press("Enter");
	await expect(rows.first()).toContainText("Alpha application");

	const search = page.getByRole("searchbox", { name: "Search resumes" });
	await search.fill("  uNTITLED  ");
	await expect(rows).toHaveCount(1);
	await rows.first().click();
	await library.click();
	await expect(search).toHaveValue("  uNTITLED  ");
	await expect(page.getByRole("button", { name: "Sort resumes, Title A–Z" })).toBeVisible();
	await expect(rows).toHaveCount(1);

	await search.fill("no matches here");
	await expect(page.getByRole("heading", { name: "No matching resumes" })).toBeVisible();
	await expect(page.getByText("Try a different title.")).toBeVisible();
	await expect(page.getByRole("status").filter({ hasText: "0 matching resumes" })).toHaveCount(1);
	await page.getByRole("button", { name: "Clear search" }).press("Enter");
	await expect(search).toBeFocused();
	await expect(rows).toHaveCount(2);
});

for (const width of [320, 820, 1440]) {
	test(`keeps page guides and the Library empty state within the viewport at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await page.goto("/");
		await page.getByRole("button", { name: "Summary", exact: true }).click();
		await page
			.getByRole("textbox", { name: "Professional summary" })
			.fill("I build reliable applications that people can use with confidence. ".repeat(90));
		const previewTab = page.getByRole("tab", { name: "Preview" });
		if (width < 1024) await previewTab.click();

		const preview = page.getByRole("region", { name: "Scrollable resume preview" });
		const label = preview.locator(".resume-page-guide-label").first();
		await expect(label).toHaveText("Page 2");
		await expect(label).toBeVisible();
		const frame = preview.locator(".resume-preview-frame");
		const bounds = await frame.boundingBox();
		const marker = await label.boundingBox();
		expect(marker!.x).toBeGreaterThanOrEqual(bounds!.x + bounds!.width);
		expect(await preview.evaluate((element) => element.scrollWidth)).toBe(
			await preview.evaluate((element) => element.clientWidth),
		);

		await page.getByRole("radio", { name: "75%", exact: true }).click();
		await label.scrollIntoViewIfNeeded();
		await expect(label).toBeInViewport({ ratio: 1 });
		await page.emulateMedia({ media: "print" });
		await expect(label).toBeHidden();
		await expect(page.locator("[data-resume-sheet]")).toBeVisible();
		await page.emulateMedia({ media: "screen" });
		await page.getByRole("link", { name: "Library", exact: true }).click();
		const topBar = page.getByRole("banner");
		const transfer = topBar.getByRole("button", { name: "Transfer", exact: true });
		const backup = topBar.getByRole("button", { name: "Backup", exact: true });
		const theme = topBar.getByRole("button", { name: /^Theme:/u });
		const newResume = page
			.getByRole("main")
			.getByRole("button", { name: "New resume", exact: true });
		await expect(transfer).toBeInViewport();
		await expect(backup).toHaveText("Backup");
		await expect(theme).toHaveText("Theme");
		await expect(newResume).toBeInViewport();
		const transferBounds = (await transfer.boundingBox())!;
		const brandBounds = (await topBar.getByText("Pahina", { exact: true }).boundingBox())!;
		expect(transferBounds.y).toBeLessThan(brandBounds.y + brandBounds.height);
		expect(transferBounds.y + transferBounds.height).toBeGreaterThan(brandBounds.y);
		expect(transferBounds.y).toBeLessThan((await newResume.boundingBox())!.y);
		await page.getByRole("searchbox", { name: "Search resumes" }).fill("zz😀".repeat(300));
		await expect(page.getByRole("heading", { name: "No matching resumes" })).toBeInViewport();
		await expect(page.getByRole("button", { name: "Clear search" })).toBeInViewport();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	});
}

for (const width of [390, 1280]) {
	test(`compares job keywords and restores focus at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		await page.goto("/");
		const headline = page.getByRole("textbox", { name: "Headline" });
		await headline.fill("WebGPU engineer");
		const ats = page.getByRole("button", { name: /^ATS Check/ });
		async function openMatcher() {
			await ats.click();
			await page.getByRole("button", { name: "Match job keywords" }).click();
		}
		await openMatcher();
		const dialog = page.getByRole("dialog", { name: "Job keywords" });
		await expect(dialog.getByRole("heading", { name: "Job keywords" })).toBeFocused();
		const job = dialog.getByRole("textbox", { name: "Job description" });
		await job.fill("Experience with WebGPU and Crostini.");
		await dialog.getByRole("button", { name: "Compare keywords" }).click();
		const matched = dialog.getByRole("region", { name: "In your resume", exact: true });
		const missing = dialog.getByRole("region", { name: "Missing from your resume", exact: true });
		await expect(matched.getByText("WebGPU", { exact: true })).toBeVisible();
		await expect(missing.getByText("Crostini", { exact: true })).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(dialog).toBeHidden();
		await expect(ats).toBeFocused();

		await headline.fill("Crostini engineer");
		await openMatcher();
		await expect(job).toHaveValue("Experience with WebGPU and Crostini.");
		await expect(matched.getByText("Crostini", { exact: true })).toBeVisible();
		await expect(missing.getByText("WebGPU", { exact: true })).toBeVisible();
		await page.reload();
		await openMatcher();
		await expect(job).toHaveValue("");
	});
}

test("keeps the editor open when Back would leave an unsaved draft", async ({ page }) => {
	await page.addInitScript(() => {
		let failSaves = false;
		window.addEventListener("simulate-save-failure", () => {
			failSaves = true;
		});
		window.addEventListener("restore-saving", () => {
			failSaves = false;
		});
		const originalPut = IDBObjectStore.prototype.put;
		IDBObjectStore.prototype.put = function (
			this: IDBObjectStore,
			...args: Parameters<IDBObjectStore["put"]>
		) {
			if (this.name === "resumes" && failSaves) {
				throw new DOMException("Simulated quota failure", "QuotaExceededError");
			}
			return originalPut.apply(this, args);
		};
	});
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	const sample = page.getByRole("list", { name: "Saved resumes" }).getByRole("link");
	await sample.click();
	const name = page.getByRole("textbox", { name: "Full name" });
	await expect(name).toBeVisible();
	const resumeUrl = page.url();
	await page.evaluate(() => window.dispatchEvent(new Event("simulate-save-failure")));
	await name.fill("Unsaved example");
	await page.evaluate(() => history.back());

	await expect(page.getByText("Changes are unsaved")).toBeVisible();
	await expect(page).toHaveURL(resumeUrl);
	await expect(name).toHaveValue("Unsaved example");
	await expect(page.getByRole("button", { name: "Export draft" })).toBeEnabled();

	await page.evaluate(() => window.dispatchEvent(new Event("restore-saving")));
	await page.evaluate(() => history.back());
	await expect(page).toHaveURL("/");
	await expect(sample).toBeFocused();
	await page.reload();
	await sample.click();
	await expect(name).toHaveValue("Unsaved example");
});

test("restores keyboard focus after dismissing library dialogs", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("link", { name: "Library", exact: true }).click();
	const actions = page.getByRole("button", { name: /^Actions for / });
	await actions.press("Enter");
	await page.getByRole("menuitem", { name: "Rename" }).press("Enter");
	const rename = page.getByRole("dialog", { name: "Rename resume" });
	await expect(rename.getByRole("textbox", { name: "Resume title" })).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(rename).toBeHidden();
	await expect(actions).toBeFocused();

	const backup = page.getByRole("button", { name: "Backup" });
	await backup.press("Enter");
	await page.getByRole("menuitem", { name: "Import JSON" }).press("Enter");
	const importDialog = page.getByRole("dialog", { name: "Import JSON" });
	await expect(importDialog).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(importDialog).toBeHidden();
	await expect(backup).toBeFocused();
});

test.describe("narrow workspace", () => {
	test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });

	test("keeps the editor actions, including Export, on a single row", async ({ page }) => {
		await page.goto("/");
		const history = page.getByRole("group", { name: "Edit history" });
		const exportButton = page.getByRole("button", { name: "Export", exact: true });
		await expect(exportButton).toBeVisible();
		const [historyBounds, exportBounds] = await Promise.all([
			history.boundingBox(),
			exportButton.boundingBox(),
		]);
		expect(historyBounds).not.toBeNull();
		expect(exportBounds).not.toBeNull();
		expect(Math.abs(historyBounds!.y - exportBounds!.y)).toBeLessThan(8);
		await exportButton.tap();
		await expect(page.getByRole("menuitem", { name: "Download PDF" })).toBeVisible();
	});

	test("keeps long dialog actions inside the viewport at 200% text size", async ({ page }) => {
		await page.goto("/");
		await page.locator("html").evaluate((root) => {
			root.style.fontSize = "200%";
		});
		await page.getByRole("button", { name: "Backup", exact: true }).click();
		await page.getByRole("menuitem", { name: "Import JSON" }).click();
		const dialog = page.getByRole("dialog", { name: "Import JSON" });
		await expect(dialog).toBeVisible();
		await dialog.locator('input[type="file"]').setInputFiles({
			name: "draft.json",
			mimeType: "application/json",
			buffer: Buffer.from(JSON.stringify(createBlankResume())),
		});
		await expect(dialog.getByRole("button", { name: "Replace workspace…" })).toBeVisible();
		const { clientWidth, scrollWidth } = await dialog.evaluate((element) => ({
			clientWidth: element.clientWidth,
			scrollWidth: element.scrollWidth,
		}));
		expect(scrollWidth).toBe(clientWidth);
	});
});
