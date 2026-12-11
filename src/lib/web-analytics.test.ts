import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackDownload, trackPrint } from "./web-analytics";

const fetchMock = vi.fn<typeof fetch>();
const productionOrigin = "https://pahina-app.vercel.app";

beforeEach(() => {
	fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
	vi.stubGlobal("fetch", fetchMock);
	vi.stubGlobal("location", new URL(`${productionOrigin}/?private=query#/resume/private-id`));
	vi.stubGlobal("navigator", { onLine: true });
	vi.stubEnv("PROD", true);
	vi.stubEnv("VITE_POSTHOG_KEY", "phc_test");
	vi.stubEnv("VITE_POSTHOG_REGION", "");
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

describe("export analytics", () => {
	it("sends a single allowlisted download event for a ZIP handoff", () => {
		trackDownload("docx", "library", "zip");

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, request] = fetchMock.mock.calls[0];
		expect(url).toBe("https://us.i.posthog.com/i/v0/e/");
		expect(request).toMatchObject({
			method: "POST",
			credentials: "omit",
			referrerPolicy: "no-referrer",
			redirect: "error",
		});
		expect(JSON.parse(String(request?.body))).toEqual({
			api_key: "phc_test",
			event: "download_started",
			distinct_id: expect.stringMatching(/^[0-9a-f-]{36}$/u),
			properties: {
				format: "docx",
				source: "library",
				container: "zip",
				app: "pahina",
				$process_person_profile: false,
				$geoip_disable: true,
			},
		});
	});

	it("records print requests separately and generates unrelated event IDs", () => {
		vi.stubEnv("VITE_POSTHOG_REGION", "eu");
		trackDownload("pdf", "cover_letter");
		trackPrint("cover_letter");

		const [[, download], [url, print]] = fetchMock.mock.calls;
		const downloadPayload = JSON.parse(String(download?.body));
		const printPayload = JSON.parse(String(print?.body));
		expect(url).toBe("https://eu.i.posthog.com/i/v0/e/");
		expect(downloadPayload.properties.container).toBe("file");
		expect(printPayload).toEqual({
			api_key: "phc_test",
			event: "print_requested",
			distinct_id: expect.stringMatching(/^[0-9a-f-]{36}$/u),
			properties: {
				source: "cover_letter",
				app: "pahina",
				$process_person_profile: false,
				$geoip_disable: true,
			},
		});
		expect(printPayload.distinct_id).not.toBe(downloadPayload.distinct_id);
	});

	it.each([
		{ onLine: false },
		{ onLine: true, globalPrivacyControl: true },
		{ onLine: true, doNotTrack: "1" },
	])("skips capture with browser settings %j", (browser) => {
		vi.stubGlobal("navigator", browser);
		trackDownload("txt", "resume_editor");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it.each([
		["PROD", false],
		["VITE_POSTHOG_KEY", " "],
		["VITE_POSTHOG_REGION", "https://example.com"],
	] as const)("skips capture when %s is %s", (name, value) => {
		vi.stubEnv(name, value);
		trackDownload("md", "resume_editor");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("skips capture on a preview origin", () => {
		vi.stubGlobal("location", new URL("https://pahina-preview.vercel.app/"));
		trackPrint("resume_editor");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("tolerates a blocked request", async () => {
		fetchMock.mockRejectedValueOnce(new TypeError("Blocked"));
		expect(() => trackDownload("json", "workspace_backup")).not.toThrow();
		await Promise.resolve();
	});
});
