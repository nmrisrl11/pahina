import { renderToStaticMarkup } from "react-dom/server";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

type TestRouter = ReturnType<typeof createMemoryRouter>;

let db: (typeof import("@/db/db"))["db"];
let router: TestRouter | undefined;

beforeEach(async () => {
	vi.resetModules();
	({ db } = await import("@/db/db"));
	await db.delete();
	await db.open();
});

afterEach(async () => {
	router?.dispose();
	router = undefined;
	vi.restoreAllMocks();
	await db.delete();
});

async function open(path: string): Promise<TestRouter> {
	const { workspaceRoutes } = await import("@/features/workspace/workspace-routes");
	const instance = createMemoryRouter(workspaceRoutes, { initialEntries: [path] });
	router = instance;
	await vi.waitFor(() => expect(instance.state.initialized).toBe(true), { timeout: 10000 });
	return instance;
}

function markup(instance: TestRouter) {
	return renderToStaticMarkup(<RouterProvider router={instance} />);
}

it("opens an editable sample on the first visit to the root", { timeout: 15000 }, async () => {
	const { editorStore } = await import("@/stores/editor-store");
	const { resumeRepository } = await import("@/db/repositories/resume-repository");
	const instance = await open("/");

	const summaries = await resumeRepository.listSummaries();
	expect(summaries).toHaveLength(1);
	const [sample] = summaries;
	expect(sample?.isSample).toBe(true);
	expect(instance.state.location.pathname).toBe(`/resume/${sample?.id}`);
	expect(editorStore.getState().getActiveResume()?.id).toBe(sample?.id);

	await instance.navigate("/");
	expect(instance.state.location.pathname).toBe("/");
});

it("keeps a previously initialized library empty after the last resume is removed", async () => {
	const { settingsRepository } = await import("@/db/repositories/settings-repository");
	const { resumeRepository } = await import("@/db/repositories/resume-repository");
	await settingsRepository.update({ hasInitializedWorkspace: true });
	const instance = await open("/");

	expect(instance.state.location.pathname).toBe("/");
	expect(await resumeRepository.listSummaries()).toEqual([]);
});

it("displays an untitled Library row for a whitespace-only legacy title", async () => {
	const { createBlankResume } = await import("@/data/sample-resume");
	const { resumeRepository } = await import("@/db/repositories/resume-repository");
	const legacy = { ...createBlankResume(), title: "  ", updatedAt: Number.MAX_SAFE_INTEGER };
	await resumeRepository.importMany([legacy], "replace");
	const instance = await open("/");

	expect(markup(instance)).toContain('title="Open Untitled resume"');
	expect(await resumeRepository.getById(legacy.id)).toEqual(legacy);
});

it("opens a bookmarked resume by ID and returns to the library", { timeout: 15000 }, async () => {
	const { createBlankResume } = await import("@/data/sample-resume");
	const { resumeRepository } = await import("@/db/repositories/resume-repository");
	const { editorStore } = await import("@/stores/editor-store");
	const first = await resumeRepository.create(createBlankResume("First application"));
	const second = await resumeRepository.create(createBlankResume("Second application"));
	const instance = await open(`/resume/${first.id}`);

	expect(instance.state.errors).toBeNull();
	expect(editorStore.getState().getActiveResume()?.id).toBe(first.id);
	expect(await resumeRepository.list()).toHaveLength(2);
	await instance.navigate(`/resume/${second.id}`);
	expect(editorStore.getState().getActiveResume()?.id).toBe(second.id);
	await instance.navigate("/");
	expect(markup(instance)).toMatch(/<h1[^>]*>Library<\/h1>/);

	await resumeRepository.remove(second.id);
	await instance.navigate(`/resume/${second.id}`);
	expect(markup(instance)).toContain("Resume not found");
});

it.each(["invalid-id", "12345678-1234-4234-8234-123456789abc"])(
	"shows the unavailable resume view for %s",
	async (id) => {
		const instance = await open(`/resume/${id}`);

		expect(Object.values(instance.state.errors ?? {})).toEqual([
			expect.objectContaining({ status: 404 }),
		]);
		expect(markup(instance)).toContain("Resume not found");
		expect(markup(instance)).toContain("This resume isn’t saved in this browser.");
		expect(markup(instance)).toContain('href="/"');
		await instance.navigate("/");
		expect(instance.state.location.pathname).toBe("/");
	},
);

it("distinguishes an unknown route from an empty resume library", async () => {
	const { EmptyWorkspace } = await import("@/features/workspace/workspace-states");
	const instance = await open("/unknown-route");
	const unknown = markup(instance);
	const empty = renderToStaticMarkup(
		<EmptyWorkspace onCreateBlank={vi.fn()} onCreateSample={vi.fn()} />,
	);

	expect(unknown).toContain("Page not found");
	expect(unknown).not.toContain("No resumes yet");
	expect(empty).toContain("No resumes yet");
	expect(empty).not.toContain("Page not found");
	await instance.navigate("/");
	expect(instance.state.location.pathname).toBe("/");
});

it("retries after the workspace loader fails to open storage", async () => {
	const { settingsRepository } = await import("@/db/repositories/settings-repository");
	const { resumeRepository } = await import("@/db/repositories/resume-repository");
	const connection = vi
		.spyOn(settingsRepository, "open")
		.mockRejectedValueOnce(new Error("Storage unavailable"));
	const instance = await open("/");

	expect(markup(instance)).toContain("Couldn’t open local storage");
	await instance.navigate("/", { replace: true });
	expect(instance.state.errors).toBeNull();
	expect(connection).toHaveBeenCalledTimes(2);
	expect(await resumeRepository.listSummaries()).toHaveLength(1);
});

it("keeps the in-memory draft when the editor route restarts after a failed save", async () => {
	const { createBlankResume } = await import("@/data/sample-resume");
	const { resumeRepository } = await import("@/db/repositories/resume-repository");
	const { editorStore } = await import("@/stores/editor-store");
	const resume = await resumeRepository.create(createBlankResume());
	const path = `/resume/${resume.id}`;
	const instance = await open(path);
	const editor = editorStore.getState();
	vi.spyOn(resumeRepository, "save").mockRejectedValueOnce(new Error("Storage unavailable"));
	editor.setSummary("Unsaved edit");
	await expect(editor.flush()).rejects.toThrow("Storage unavailable");

	await instance.navigate(path, { replace: true });
	expect(instance.state.errors).toBeNull();
	expect(editor.getActiveResume()).toMatchObject({ id: resume.id, summary: "Unsaved edit" });
	expect(await resumeRepository.getById(resume.id)).toMatchObject({ summary: resume.summary });
});
