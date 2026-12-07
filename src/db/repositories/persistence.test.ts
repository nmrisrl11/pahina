import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBlankResume, createSampleResume } from "@/data/sample-resume";
import { db } from "@/db/db";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { settingsRepository } from "@/db/repositories/settings-repository";
import { seedInitialResume } from "@/db/seed";
import { defaultAppSettings } from "@/schemas/settings-schema";

beforeEach(async () => {
	await db.delete();
	await db.open();
});

afterEach(async () => {
	vi.restoreAllMocks();
	await db.delete();
});

describe("resume repository", () => {
	it("creates, updates, orders, fetches, and removes resumes", async () => {
		const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
		const draft = createBlankResume("Developer");
		const developer = await resumeRepository.create(draft);
		now.mockReturnValue(2_000);
		const designer = await resumeRepository.create(createBlankResume("Designer"));
		now.mockReturnValue(3_000);
		const saved = await resumeRepository.save({ ...developer, summary: "Builds accessible apps." });

		expect(developer.id).not.toBe(draft.id);
		expect(saved).toMatchObject({ createdAt: 1_000, updatedAt: 3_000 });
		expect(await resumeRepository.list()).toEqual([saved, designer]);
		expect(await resumeRepository.listSummaries()).toEqual([
			{ id: developer.id, title: "Developer", updatedAt: 3_000, isSample: false },
			{ id: designer.id, title: "Designer", updatedAt: 2_000, isSample: false },
		]);
		expect(await resumeRepository.getById(developer.id)).toEqual(saved);
		await resumeRepository.remove(designer.id);
		expect(await resumeRepository.getById(designer.id)).toBeUndefined();
		expect((await resumeRepository.listSummaries()).map(({ id }) => id)).toEqual([developer.id]);
	});

	it("removes only selected resumes and counts each existing ID once", async () => {
		const first = await resumeRepository.create(createBlankResume("Same title"));
		const second = await resumeRepository.create(createBlankResume("Second"));
		const remaining = await resumeRepository.create(createBlankResume("Same title"));
		await settingsRepository.update({ lastActiveResumeId: remaining.id });
		const ids = [first.id, second.id, first.id, crypto.randomUUID()];

		await expect(resumeRepository.removeMany(ids)).resolves.toBe(2);
		await expect(resumeRepository.removeMany(ids)).resolves.toBe(0);
		await expect(resumeRepository.removeMany([])).resolves.toBe(0);
		expect(await resumeRepository.list()).toEqual([remaining]);
		expect((await resumeRepository.listSummaries()).map(({ id }) => id)).toEqual([remaining.id]);
		expect((await settingsRepository.get()).lastActiveResumeId).toBe(remaining.id);
	});

	it("rolls back the entire batch if updating settings fails after deleting the records", async () => {
		const first = await resumeRepository.create(createBlankResume("First"));
		const second = await resumeRepository.create(createBlankResume("Second"));
		await settingsRepository.update({ lastActiveResumeId: second.id });
		vi.spyOn(settingsRepository, "update").mockImplementationOnce(() => {
			throw new Error("Storage unavailable");
		});

		await expect(resumeRepository.removeMany([first.id, second.id])).rejects.toThrow(
			"Storage unavailable",
		);
		expect(await resumeRepository.getById(first.id)).toEqual(first);
		expect(await resumeRepository.getById(second.id)).toEqual(second);
		expect((await resumeRepository.listSummaries()).map(({ id }) => id).sort()).toEqual(
			[first.id, second.id].sort(),
		);
		expect((await settingsRepository.get()).lastActiveResumeId).toBe(second.id);

		await expect(resumeRepository.removeMany([first.id, second.id])).resolves.toBe(2);
		db.close();
		await db.open();
		expect(await seedInitialResume()).toBeUndefined();
		expect(await resumeRepository.list()).toEqual([]);
		expect(await resumeRepository.listSummaries()).toEqual([]);
		expect(await settingsRepository.get()).toMatchObject({
			lastActiveResumeId: null,
			hasInitializedWorkspace: true,
		});
	});

	it("duplicates sample content under a new ID without sharing nested data", async () => {
		const sample = await seedInitialResume();
		if (!sample) throw new Error("Expected a seeded sample");

		const copy = await resumeRepository.duplicate(sample.id);
		if (!copy) throw new Error("Expected a duplicated resume");

		expect(copy).toMatchObject({
			title: "Sample resume (Copy)",
			isSample: false,
			basics: sample.basics,
		});
		expect(copy.id).not.toBe(sample.id);
		expect(copy.basics).not.toBe(sample.basics);
		copy.basics.fullName = "Edited copy";
		await resumeRepository.save(copy);

		expect(await resumeRepository.getById(sample.id)).toEqual(sample);
		expect(await resumeRepository.duplicate(crypto.randomUUID())).toBeUndefined();
		const edited = await resumeRepository.save({ ...sample, summary: "My resume." });
		expect(edited.isSample).toBe(false);
		expect(
			(await resumeRepository.listSummaries()).find(({ id }) => id === sample.id)?.isSample,
		).toBe(false);
	});

	it("merges local and repeated incoming IDs without overwriting any resume", async () => {
		const original = await resumeRepository.create(createBlankResume("Local"));
		const fresh = createBlankResume("Fresh");
		const [collision, first, second] = await resumeRepository.importMany(
			[{ ...original, title: "Incoming" }, fresh, fresh],
			"merge",
		);

		expect(collision).toMatchObject({ title: "Incoming (Imported)" });
		expect(first).toEqual(fresh);
		expect(second).toMatchObject({ title: "Fresh (Imported)" });
		expect(new Set([original.id, collision.id, first.id, second.id]).size).toBe(4);
		expect(await resumeRepository.getById(original.id)).toEqual(original);
		expect(await resumeRepository.list()).toHaveLength(4);
		expect((await resumeRepository.listSummaries()).map(({ id }) => id).sort()).toEqual(
			[original.id, collision.id, first.id, second.id].sort(),
		);
	});

	it("leaves existing data intact when an invalid or duplicate replacement fails", async () => {
		const original = await resumeRepository.create(createBlankResume("Local"));
		const incoming = createSampleResume("developer");
		await settingsRepository.update({ lastActiveResumeId: original.id });

		await expect(
			resumeRepository.importMany([incoming, { id: "invalid" }], "replace"),
		).rejects.toThrow();
		await expect(resumeRepository.importMany([incoming, incoming], "replace")).rejects.toThrow();
		expect(await resumeRepository.list()).toEqual([original]);
		expect((await resumeRepository.listSummaries()).map(({ id }) => id)).toEqual([original.id]);
		expect((await settingsRepository.get()).lastActiveResumeId).toBe(original.id);

		expect(await resumeRepository.importMany([incoming], "replace")).toEqual([incoming]);
		expect(await resumeRepository.list()).toEqual([incoming]);
		expect((await resumeRepository.listSummaries()).map(({ id }) => id)).toEqual([incoming.id]);
		expect((await settingsRepository.get()).lastActiveResumeId).toBeNull();
	});
});

describe("workspace initialization and settings", () => {
	it("adds summaries to a version 1 database without changing saved resumes", async () => {
		await db.delete();
		const legacy = new Dexie(db.name);
		legacy.version(1).stores({ resumes: "id, title, updatedAt, createdAt", settings: "id" });
		const sample = createSampleResume("developer");
		try {
			await legacy.table("resumes").add(sample);
			await legacy.table("settings").add({ ...defaultAppSettings, theme: "dark" });
		} finally {
			legacy.close();
		}
		await db.open();

		expect(await resumeRepository.listSummaries()).toEqual([
			{ id: sample.id, title: sample.title, updatedAt: sample.updatedAt, isSample: true },
		]);
		expect(await resumeRepository.getById(sample.id)).toEqual(sample);
		expect((await settingsRepository.get()).theme).toBe("dark");
	});
	it("reopens storage after a failed connection attempt", async () => {
		await settingsRepository.update({ theme: "dark" });
		db.close();
		vi.spyOn(db, "open").mockRejectedValueOnce(new Error("Storage unavailable"));

		await expect(settingsRepository.open()).rejects.toThrow("Storage unavailable");
		await settingsRepository.open();

		expect((await settingsRepository.get()).theme).toBe("dark");
	});

	it("seeds one sample across overlapping startup calls and keeps it on reopen", async () => {
		const random = vi.spyOn(Math, "random").mockReturnValue(0);
		const results = await Promise.all([seedInitialResume(), seedInitialResume()]);
		const [sample] = await resumeRepository.list();

		expect(results).toEqual([sample, undefined]);
		expect(sample).toMatchObject({
			isSample: true,
			title: "Sample resume",
			basics: { headline: "Front-end Developer" },
		});
		expect((await settingsRepository.get()).lastActiveResumeId).toBe(sample.id);

		random.mockReturnValue(0.99);
		db.close();
		await db.open();

		expect(await seedInitialResume()).toBeUndefined();
		expect(await resumeRepository.list()).toEqual([sample]);
	});

	it("keeps an intentionally empty workspace after the database reopens", async () => {
		const sample = await seedInitialResume();
		if (!sample) throw new Error("Expected a seeded sample");
		await resumeRepository.remove(sample.id);
		db.close();
		await db.open();

		expect(await seedInitialResume()).toBeUndefined();
		expect(await resumeRepository.list()).toEqual([]);
		expect(await settingsRepository.get()).toMatchObject({
			lastActiveResumeId: null,
			hasDismissedSampleBanner: false,
			hasInitializedWorkspace: true,
		});
	});

	it("preserves existing resumes and respects an explicitly empty workspace import", async () => {
		const local = await resumeRepository.create(createBlankResume());
		expect(await seedInitialResume()).toBeUndefined();
		expect(await resumeRepository.list()).toEqual([local]);

		await resumeRepository.importMany([], "replace");
		expect(await seedInitialResume()).toBeUndefined();
		expect(await resumeRepository.list()).toEqual([]);
	});

	it("defaults settings and combines concurrent edits with first-run initialization", async () => {
		expect(await settingsRepository.get()).toEqual(defaultAppSettings);

		await Promise.all([
			settingsRepository.update({ theme: "dark" }),
			seedInitialResume(),
			settingsRepository.update({ previewZoom: 75, hasDismissedSampleBanner: true }),
		]);
		expect(await settingsRepository.get()).toMatchObject({
			theme: "dark",
			previewZoom: 75,
			hasDismissedSampleBanner: true,
			hasInitializedWorkspace: true,
		});
	});
});
