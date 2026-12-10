import { afterEach, beforeEach, expect, it } from "vitest";
import { createBlankResume } from "@/data/sample-resume";
import { db } from "@/db/db";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { resumeSnapshotRepository } from "@/db/repositories/resume-snapshot-repository";
import {
	importResumeTransfer,
	reviewResumeTransfer,
	TransferReviewChangedError,
} from "@/db/repositories/resume-transfer-repository";

beforeEach(async () => {
	await db.delete();
	await db.open();
});

afterEach(async () => {
	await db.delete();
});

it("imports new resumes, skips identical resumes, and applies each conflict decision", async () => {
	const [keep, replace, both, same] = await Promise.all(
		["Keep", "Replace", "Both", "Same"].map((title) =>
			resumeRepository.create({ ...createBlankResume(title), summary: "This device" }),
		),
	);
	const incoming = [keep, replace, both].map((resume) => ({ ...resume, summary: "Incoming" }));
	const added = createBlankResume("New resume");
	const review = await reviewResumeTransfer([
		...incoming,
		{ ...same, updatedAt: same.updatedAt + 1 },
		added,
	]);
	expect(review.map(({ kind }) => kind)).toEqual([
		"conflict",
		"conflict",
		"conflict",
		"identical",
		"new",
	]);
	await expect(
		importResumeTransfer(review, new Map([[replace.id, "keep-incoming"]])),
	).rejects.toThrow("every conflict");
	expect(await resumeRepository.getById(replace.id)).toEqual(replace);

	const count = await importResumeTransfer(
		review,
		new Map([
			[keep.id, "keep-local"],
			[replace.id, "keep-incoming"],
			[both.id, "keep-both"],
		]),
	);
	expect(count).toEqual({ resumes: 3, snapshots: 0 });
	expect(await resumeRepository.getById(keep.id)).toEqual(keep);
	expect(await resumeRepository.getById(replace.id)).toMatchObject({ summary: "Incoming" });
	expect(await resumeRepository.getById(both.id)).toEqual(both);
	expect(await resumeRepository.getById(same.id)).toEqual(same);
	expect(await resumeRepository.getById(added.id)).toEqual(added);
	expect(await resumeRepository.listSummaries()).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ title: "Both (Received)" }),
			expect.objectContaining({ id: added.id }),
		]),
	);
});

it("rejects a stale review before modifying the Library", async () => {
	const local = await resumeRepository.create(createBlankResume("Original"));
	const added = createBlankResume("Other resume");
	const incoming = { ...local, summary: "Incoming" };
	const review = await reviewResumeTransfer([incoming, added]);
	const changed = await resumeRepository.save(
		{ ...local, summary: "Changed in another tab" },
		local,
	);
	await expect(
		importResumeTransfer(review, new Map([[local.id, "keep-incoming"]])),
	).rejects.toThrow(TransferReviewChangedError);
	expect(await resumeRepository.list()).toEqual([changed]);
});

it("attaches received history to the chosen resume and preserves locally saved history", async () => {
	const [keep, replace, both, same] = await Promise.all(
		["Keep", "Replace", "Both", "Same"].map((title) =>
			resumeRepository.create(createBlankResume(title)),
		),
	);
	const localHistory = await resumeSnapshotRepository.create("Local history", both);
	const added = createBlankResume("New resume");
	const resumes = [keep, replace, both].map((resume) => ({ ...resume, summary: "Incoming" }));
	resumes.push({ ...same, summary: same.summary }, { ...added, summary: "New" });
	const snapshots = resumes.map((resume) => ({
		id: resume.id === both.id ? localHistory.id : crypto.randomUUID(),
		resumeId: resume.id,
		name: `History for ${resume.title}`,
		createdAt: 123,
		resume: { ...resume, summary: "Snapshot text" },
	}));
	const review = await reviewResumeTransfer(resumes, snapshots);
	expect(
		await importResumeTransfer(
			review,
			new Map([
				[keep.id, "keep-local"],
				[replace.id, "keep-incoming"],
				[both.id, "keep-both"],
			]),
		),
	).toEqual({ resumes: 3, snapshots: 4 });
	expect(await resumeSnapshotRepository.list(keep.id)).toEqual([]);
	expect(await resumeSnapshotRepository.list(both.id)).toEqual([localHistory]);
	const copy = (await resumeRepository.list()).find(({ title }) => title === "Both (Received)")!;
	const history = await resumeSnapshotRepository.list(copy.id);
	expect(history).toHaveLength(1);
	expect(history[0].id).not.toBe(localHistory.id);
	expect(history[0]).toMatchObject({
		name: "History for Both",
		resumeId: copy.id,
		resume: { id: copy.id, summary: "Snapshot text" },
	});
	for (const resume of [replace, same, added]) {
		expect(await resumeSnapshotRepository.list(resume.id)).toMatchObject([
			{ name: `History for ${resume.title}`, resumeId: resume.id },
		]);
	}
	const sameIndex = resumes.findIndex(({ id }) => id === same.id);
	const repeated = await reviewResumeTransfer([same], [snapshots[sameIndex]]);
	expect(repeated[0].newSnapshots).toEqual([]);
	expect(await importResumeTransfer(repeated, new Map())).toEqual({ resumes: 0, snapshots: 0 });
});
