import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBlankResume } from "@/data/sample-resume";
import { db } from "@/db/db";
import { ResumeSaveConflictError, resumeRepository } from "@/db/repositories/resume-repository";
import { settingsRepository } from "@/db/repositories/settings-repository";
import { createEditorStore } from "@/stores/editor-store";
import { createUiStore } from "@/stores/ui-store";

beforeEach(async () => {
	await db.delete();
	await db.open();
});

afterEach(async () => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	await db.delete();
});

async function initializedEditor() {
	const editor = createEditorStore();
	await editor.getState().initialize();
	return editor;
}

describe("editor store", () => {
	it("preserves a legacy cover letter when a new letter is added", async () => {
		const editor = await initializedEditor();
		const original = await resumeRepository.create({
			...createBlankResume("Legacy resume"),
			coverLetter: "Existing application",
		});
		await editor.getState().openResume(original.id);
		const id = editor.getState().createCoverLetter();
		editor.getState().updateCoverLetter(id, "text", "Second application");
		await editor.getState().flush();
		const saved = await resumeRepository.getById(original.id);
		expect(saved?.coverLetter).toBeUndefined();
		expect(saved?.coverLetters).toEqual([
			expect.objectContaining({ text: "Existing application" }),
			expect.objectContaining({ id, text: "Second application" }),
		]);
		editor.getState().removeCoverLetter(id);
		editor.getState().undo();
		await editor.getState().flush();
		expect((await resumeRepository.getById(original.id))?.coverLetters).toEqual(
			saved?.coverLetters,
		);
	});

	it("seeds the library without loading an editor draft", async () => {
		const editor = createEditorStore();
		await editor.getState().initialize({ restoreActive: false });

		expect(editor.getState().getActiveResume()).toBeNull();
		const summaries = await resumeRepository.listSummaries();
		expect(summaries).toEqual([
			{
				id: expect.any(String),
				title: "Sample resume",
				updatedAt: expect.any(Number),
				isSample: true,
			},
		]);
		await editor.getState().openResume(summaries[0].id);
		expect(editor.getState().getActiveResume()?.id).toBe(summaries[0].id);
	});

	it("renames a library row by ID and reopens the updated title in another editor", async () => {
		const editor = await initializedEditor();
		const original = editor.getState().getActiveResume()!;
		const library = createEditorStore();
		await library.getState().initialize({ restoreActive: false });
		const blank = await library.getState().createResume("Other resume");

		await expect(library.getState().renameResume(original.id, "  ")).rejects.toThrow();
		await library.getState().renameResume(original.id, "  Retail application  ");
		expect(library.getState().getActiveResume()).toEqual(blank);
		expect(await editor.getState().openResume(original.id)).toMatchObject({
			title: "Retail application",
			basics: original.basics,
		});
		expect(editor.getState().getActiveResume()?.title).toBe("Retail application");
	});

	it("does not activate a resume when its route request is canceled", async () => {
		const editor = await initializedEditor();
		const original = editor.getState().getActiveResume();
		const other = await resumeRepository.create(createBlankResume("Other resume"));
		const controller = new AbortController();
		vi.spyOn(resumeRepository, "getById").mockImplementationOnce(async () => {
			controller.abort();
			return other;
		});

		await expect(editor.getState().openResume(other.id, controller.signal)).rejects.toMatchObject({
			name: "AbortError",
		});
		expect(editor.getState().getActiveResume()).toEqual(original);
		expect((await settingsRepository.get()).lastActiveResumeId).toBe(original?.id);
	});

	it("appends an omitted core section without disturbing a custom order", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const resume = createBlankResume();
		resume.sectionOrder = resume.sectionOrder.filter(({ type }) => type !== "education");
		resume.sectionOrder.unshift({
			id: "projects",
			type: "projects",
			title: "Projects",
			visible: true,
		});
		await actions.importResumes([resume], "replace");

		actions.showCoreSection("education");
		actions.showCoreSection("education");
		expect(actions.getActiveResume()?.sectionOrder.map(({ type }) => type)).toEqual([
			"projects",
			"summary",
			"experience",
			"skills",
			"education",
		]);
		expect(editor.temporal.getState().pastStates).toHaveLength(1);
		actions.undo();
		expect(actions.getActiveResume()?.sectionOrder.some(({ type }) => type === "education")).toBe(
			false,
		);
		await actions.flush();
	});

	it("restores an imported heading as one undoable edit", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const resume = createBlankResume();
		resume.sectionOrder = resume.sectionOrder.map((section) =>
			section.type === "experience" ? { ...section, title: "Career History" } : section,
		);
		await actions.importResumes([resume], "replace");

		const title = () =>
			actions.getActiveResume()?.sectionOrder.find(({ type }) => type === "experience")?.title;
		actions.restoreStandardHeading("experience");
		actions.restoreStandardHeading("experience");
		expect(title()).toBe("Work Experience");
		expect(editor.temporal.getState().pastStates).toHaveLength(1);
		actions.undo();
		expect(title()).toBe("Career History");
		actions.redo();
		expect(title()).toBe("Work Experience");
		await actions.flush();
	});

	it("groups typing, preserves unrelated references, and persists undo and redo", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const original = actions.getActiveResume()!;
		vi.useFakeTimers({ toFake: ["Date", "clearTimeout", "setTimeout"] });
		actions.setSummary("Edited");
		actions.setSummary("Edited summary");
		expect(editor.getState().draft?.experience).toBe(original.experience);
		expect(editor.temporal.getState().pastStates).toHaveLength(1);

		const saved = vi.spyOn(resumeRepository, "save");
		await vi.advanceTimersByTimeAsync(349);
		expect(saved).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		await actions.flush();
		expect(saved).toHaveBeenCalledTimes(1);
		expect(editor.getState().saveStatus).toBe("saved");
		expect(actions.getActiveResume()?.isSample).toBe(false);

		actions.undo();
		await actions.flush();
		expect(await resumeRepository.getById(original.id)).toMatchObject({
			summary: original.summary,
			isSample: false,
		});
		actions.redo();
		await actions.flush();
		expect(await resumeRepository.getById(original.id)).toMatchObject({
			summary: "Edited summary",
		});
	});

	it("bounds history and treats visibility changes and reorders as discrete edits", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const original = actions.getActiveResume()!;
		const role = original.experience[0];
		actions.editRoleBullets(role.id, { type: "toggle", id: role.bullets[0].id });
		actions.editItems("experience", { type: "move", id: role.id, beforeId: null });
		expect(editor.temporal.getState().pastStates).toHaveLength(2);
		expect(actions.getActiveResume()?.experience.map(({ id }) => id)).toEqual([
			original.experience[1].id,
			role.id,
		]);
		actions.undo();
		expect(actions.getActiveResume()?.experience[0].bullets[0].visible).toBe(false);
		actions.undo();
		expect(actions.getActiveResume()?.experience).toBe(original.experience);

		for (let index = 0; index < 60; index++) {
			actions.rename(`Resume ${index}`);
		}
		expect(editor.temporal.getState().pastStates).toHaveLength(50);
		expect(editor.temporal.getState().futureStates).toHaveLength(0);
		await actions.flush();
	});

	it("edits optional sections and their entries without resetting section order", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		actions.editOptionalSections({
			type: "add",
			item: { id: "custom", type: "custom", title: "Volunteer Work", visible: true },
		});
		actions.editOptionalSections({
			type: "add",
			item: { id: "projects", type: "projects", title: "Projects", visible: true },
		});
		actions.editCustomEntries("custom", {
			type: "add",
			item: { id: "entry", title: "Volunteer", visible: true, bullets: [] },
		});
		actions.editCustomBullets("custom", "entry", {
			type: "add",
			item: { id: "bullet", text: "Coached a class", visible: true },
		});
		actions.moveSection("projects", "experience");
		actions.moveSection("custom", "skills");
		expect(actions.getActiveResume()?.sectionOrder.map(({ id }) => id)).toEqual([
			"summary",
			"projects",
			"experience",
			"custom",
			"skills",
			"education",
		]);
		actions.editOptionalSections({ type: "remove", id: "custom" });
		expect(actions.getActiveResume()?.sectionOrder.map(({ id }) => id)).toEqual([
			"summary",
			"projects",
			"experience",
			"skills",
			"education",
		]);
		expect(actions.getActiveResume()?.customSections.custom).toBeUndefined();
		actions.undo();
		expect(actions.getActiveResume()?.customSections.custom[0].bullets[0].id).toBe("bullet");
		await actions.flush();
	});

	it("records a section move once, preserves section content, and reloads the saved order", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const original = actions.getActiveResume()!;
		const originalDraft = editor.getState().draft;

		actions.moveSection("summary", "experience");
		actions.moveSection("education", "missing");
		actions.moveSection("missing", null);
		expect(editor.getState().draft).toBe(originalDraft);
		expect(editor.temporal.getState().pastStates).toHaveLength(0);

		actions.moveSection("education", "experience");
		const moved = actions.getActiveResume()!;
		expect(moved.sectionOrder.map(({ id }) => id)).toEqual([
			"summary",
			"education",
			"experience",
			"skills",
		]);
		expect(moved.sectionOrder[1]).toBe(original.sectionOrder[3]);
		expect(moved.experience).toBe(original.experience);
		expect(editor.temporal.getState().pastStates).toHaveLength(1);
		actions.undo();
		expect(actions.getActiveResume()?.sectionOrder).toBe(original.sectionOrder);
		actions.redo();
		await actions.flush();
		await actions.openResume(original.id);
		expect(actions.getActiveResume()?.sectionOrder).toEqual(moved.sectionOrder);
		expect(await resumeRepository.getById(original.id)).toMatchObject({
			sectionOrder: moved.sectionOrder,
		});
	});

	it("finishes an in-flight write before saving a newer draft and backing up", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const save = resumeRepository.save;
		let release!: () => void;
		const waiting = new Promise<void>((resolve) => {
			release = resolve;
		});
		const spy = vi
			.spyOn(resumeRepository, "save")
			.mockImplementationOnce(async (draft, version) => {
				await waiting;
				return save(draft, version);
			});
		actions.setSummary("First");
		const saving = actions.flush();
		actions.setSummary("Second");
		const backup = actions.getWorkspaceBackup();
		expect(spy).toHaveBeenCalledTimes(1);
		expect(editor.getState().saveStatus).toBe("saving");
		release();
		await saving;

		await expect(backup).resolves.toEqual({
			resumes: [expect.objectContaining({ summary: "Second" })],
			snapshots: [],
		});
		expect(spy).toHaveBeenCalledTimes(2);
		expect(editor.getState().saveStatus).toBe("saved");
	});

	it("keeps a failed draft in place, then flushes it on retry and resets history when switching", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const id = actions.getActiveResume()!.id;
		const next = await resumeRepository.create(createBlankResume("Next"));
		vi.spyOn(resumeRepository, "save").mockRejectedValueOnce(new Error("Storage unavailable"));
		actions.setSummary("Keep this");

		await expect(actions.openResume(next.id)).rejects.toThrow("Storage unavailable");
		expect(editor.getState().saveStatus).toBe("error");
		expect(actions.getActiveResume()).toMatchObject({ id, summary: "Keep this" });
		await actions.openResume(next.id);

		expect(await resumeRepository.getById(id)).toMatchObject({ summary: "Keep this" });
		expect(actions.getActiveResume()?.id).toBe(next.id);
		expect(editor.temporal.getState().pastStates).toHaveLength(0);
		expect((await settingsRepository.get()).lastActiveResumeId).toBe(next.id);
	});

	it("protects against changed or deleted records while retaining the local draft", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const original = actions.getActiveResume()!;
		actions.setSummary("Local draft");
		await resumeRepository.save({ ...original, summary: "Other tab" });
		await expect(actions.flush()).rejects.toBeInstanceOf(ResumeSaveConflictError);
		expect(await resumeRepository.getById(original.id)).toMatchObject({ summary: "Other tab" });
		expect(actions.getActiveResume()?.summary).toBe("Local draft");

		await resumeRepository.remove(original.id);
		await expect(actions.flush()).rejects.toBeInstanceOf(ResumeSaveConflictError);
		expect(await resumeRepository.getById(original.id)).toBeUndefined();
	});

	it("detects a workspace replacement with the same resume ID and timestamp", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const original = actions.getActiveResume()!;
		actions.setSummary("Local draft");
		await resumeRepository.importMany([{ ...original, summary: "Restored backup" }], "replace");

		await expect(actions.flush()).rejects.toBeInstanceOf(ResumeSaveConflictError);
		expect(await resumeRepository.getById(original.id)).toMatchObject({
			summary: "Restored backup",
		});
		expect(actions.getActiveResume()?.summary).toBe("Local draft");
	});

	it("flushes the active draft before a batch and clears it only when its resume is selected", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const active = actions.getActiveResume()!;
		const first = await resumeRepository.create(createBlankResume("First"));
		const second = await resumeRepository.create(createBlankResume("Second"));
		actions.setSummary("Pending edit");

		await expect(actions.deleteResumes([first.id, second.id])).resolves.toBe(2);
		expect(actions.getActiveResume()?.id).toBe(active.id);
		expect(await resumeRepository.getById(active.id)).toMatchObject({ summary: "Pending edit" });
		expect((await settingsRepository.get()).lastActiveResumeId).toBe(active.id);

		await expect(actions.deleteResumes([active.id])).resolves.toBe(1);
		expect(actions.getActiveResume()).toBeNull();
		expect((await settingsRepository.get()).lastActiveResumeId).toBeNull();
	});

	it("duplicates the latest draft, restores the selection, and stays empty after replace", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		const original = actions.getActiveResume()!;
		actions.setSummary("Latest version");
		const copy = await actions.duplicateResume(original.id);
		expect(copy.summary).toBe("Latest version");

		const restored = await initializedEditor();
		expect(restored.getState().getActiveResume()?.id).toBe(copy.id);
		await actions.deleteResume(copy.id);
		expect(actions.getActiveResume()?.id).toBe(original.id);

		await actions.importResumes([], "replace");
		expect(actions.getActiveResume()).toBeNull();
		expect((await initializedEditor()).getState().getActiveResume()).toBeNull();

		const imported = createBlankResume("Imported");
		await actions.importResumes([imported], "merge");
		expect((await settingsRepository.get()).lastActiveResumeId).toBe(imported.id);
	});

	it("creates and selects one new sample after the workspace is emptied", async () => {
		const random = vi.spyOn(Math, "random").mockReturnValue(0);
		const editor = await initializedEditor();
		const actions = editor.getState();
		const original = actions.getActiveResume()!;
		await actions.deleteResume(original.id);
		const reopened = (await initializedEditor()).getState();
		expect(reopened.getActiveResume()).toBeNull();

		random.mockReturnValue(0.3);
		const sample = await actions.createSampleResume();
		expect(sample).toMatchObject({
			title: "Sample resume",
			isSample: true,
			basics: { headline: "Retail Operations Supervisor" },
		});
		expect(sample?.id).not.toBe(original.id);
		expect(actions.getActiveResume()).toEqual(sample);
		expect(await resumeRepository.list()).toEqual([sample]);
		expect((await initializedEditor()).getState().getActiveResume()).toEqual(sample);

		const another = await reopened.createSampleResume();
		expect(another.id).not.toBe(sample.id);
		expect(reopened.getActiveResume()).toEqual(another);
		const resumes = await resumeRepository.list();
		expect(resumes).toHaveLength(2);
		expect(resumes).toEqual(expect.arrayContaining([another, sample]));
	});

	it("can retry sample creation after the active selection fails to save", async () => {
		const editor = await initializedEditor();
		const actions = editor.getState();
		await actions.deleteResume(actions.getActiveResume()!.id);
		vi.spyOn(settingsRepository, "update").mockRejectedValueOnce(new Error("Storage unavailable"));

		await expect(actions.createSampleResume()).rejects.toThrow("Storage unavailable");
		expect(actions.getActiveResume()).toBeNull();
		expect(await resumeRepository.list()).toEqual([]);

		await actions.createSampleResume();
		expect(actions.getActiveResume()?.isSample).toBe(true);
		expect(await resumeRepository.list()).toEqual([actions.getActiveResume()]);
	});
});

it("loads saved preferences independently from transient workspace state", async () => {
	const ui = createUiStore();
	ui.getState().setMode("preview");
	ui.getState().setOverlay({ type: "layout" });
	await Promise.all([
		ui.getState().setPreviewZoom(75),
		ui.getState().setPreviewZoom(100),
		ui.getState().setTheme("dark"),
		ui.getState().dismissSampleBanner(),
	]);

	const reopened = createUiStore();
	await reopened.getState().loadPreferences();
	expect(reopened.getState()).toMatchObject({
		previewZoom: 100,
		theme: "dark",
		hasDismissedSampleBanner: true,
		mode: "edit",
		overlay: null,
	});
});

it("starts from the first-paint theme and reconciles it with the saved preference", async () => {
	vi.stubGlobal("document", { documentElement: { dataset: { theme: "dark" } } });
	const mirror = vi.fn();
	vi.stubGlobal("window", { localStorage: { setItem: mirror } });
	await settingsRepository.update({ theme: "light" });
	const ui = createUiStore();
	expect(ui.getState().theme).toBe("dark");
	await ui.getState().loadPreferences();
	expect(ui.getState().theme).toBe("light");
	expect(mirror).toHaveBeenLastCalledWith("pahina:theme:v1", "light");
	await ui.getState().setTheme("system");
	expect((await settingsRepository.get()).theme).toBe("system");
	expect(mirror).toHaveBeenLastCalledWith("pahina:theme:v1", "system");
});

it("keeps saved theme settings usable when the first-paint mirror is blocked", async () => {
	vi.stubGlobal("window", {
		get localStorage() {
			throw new Error("Storage unavailable");
		},
	});
	const ui = createUiStore();
	await ui.getState().setTheme("dark");
	expect((await settingsRepository.get()).theme).toBe("dark");
	expect(ui.getState().theme).toBe("dark");
});
