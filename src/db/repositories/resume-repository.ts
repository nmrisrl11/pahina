import { db, toResumeSummary, type ResumeSummary } from "@/db/db";
import { settingsRepository } from "@/db/repositories/settings-repository";
import { snapshotBackupContentsSchema } from "@/schemas/backup-schema";
import {
	resumeDocumentSchema,
	resumeTitleLimit,
	resumeTitleSchema,
	truncateResumeTitle,
	type ResumeContent,
	type ResumeDocument,
} from "@/schemas/resume-schema";
import type { ResumeSnapshot } from "@/schemas/resume-snapshot-schema";

export class ResumeSaveConflictError extends Error {
	constructor() {
		super("This resume was changed or removed in another tab. Your draft is still available.");
		this.name = "ResumeSaveConflictError";
	}
}

export class ResumeUnavailableError extends Error {
	constructor() {
		super("This resume is no longer available in this browser.");
		this.name = "ResumeUnavailableError";
	}
}

export type { ResumeSummary } from "@/db/db";

// Called inside the transaction that imports the parent resumes.
export async function addImportedSnapshots(
	snapshots: readonly ResumeSnapshot[],
	remappedResumeIds: ReadonlyMap<string, string>,
) {
	if (!snapshots.length) return;
	const ids = snapshots.map(({ id }) => id);
	const usedIds = new Set(ids);
	const collisions = new Set(await db.resumeSnapshots.where("id").anyOf(ids).primaryKeys());
	const records = [];
	for (const snapshot of snapshots) {
		let { id } = snapshot;
		if (collisions.has(id)) {
			do {
				id = crypto.randomUUID();
			} while (usedIds.has(id) || (await db.resumeSnapshots.get(id)));
			usedIds.add(id);
		}
		const resumeId = remappedResumeIds.get(snapshot.resumeId) ?? snapshot.resumeId;
		records.push({ ...snapshot, id, resumeId, resume: { ...snapshot.resume, id: resumeId } });
	}
	await db.resumeSnapshots.bulkAdd(records);
}

export const resumeRepository = {
	async list(): Promise<ResumeDocument[]> {
		// Read the index in one batch, including on engines without reverse getAll().
		return (await db.resumes.orderBy("updatedAt").toArray()).reverse();
	},

	async readBackup(ids?: readonly string[]) {
		return db.transaction("r", db.resumes, db.resumeSnapshots, async () => {
			if (!ids) {
				const resumes = await resumeRepository.list();
				const snapshots = await db.resumeSnapshots.toArray();
				return { resumes, snapshots };
			}

			const resumes = (await resumeRepository.getByIds(ids)).filter(
				(resume) => resume !== undefined,
			);
			const snapshots = await db.resumeSnapshots
				.where("resumeId")
				.anyOf(resumes.map(({ id }) => id))
				.toArray();
			return { resumes, snapshots };
		});
	},

	async listSummaries(): Promise<ResumeSummary[]> {
		return (await db.resumeSummaries.orderBy("updatedAt").toArray()).reverse();
	},

	getById(id: string): Promise<ResumeDocument | undefined> {
		return db.resumes.get(id);
	},
	getByIds(ids: readonly string[]): Promise<(ResumeDocument | undefined)[]> {
		return db.resumes.bulkGet([...ids]);
	},

	getMostRecent(): Promise<ResumeDocument | undefined> {
		return db.resumes.orderBy("updatedAt").last();
	},

	async create(input: ResumeContent): Promise<ResumeDocument> {
		const now = Date.now();
		const resume = resumeDocumentSchema.parse({
			...input,
			title: resumeTitleSchema.parse(input.title),
			id: crypto.randomUUID(),
			schemaVersion: 1,
			isSample: false,
			createdAt: now,
			updatedAt: now,
		});
		await db.transaction("rw", db.resumes, db.resumeSummaries, async () => {
			await db.resumes.add(resume);
			await db.resumeSummaries.add(toResumeSummary(resume));
		});
		return resume;
	},

	async save(input: ResumeDocument, expected?: ResumeDocument): Promise<ResumeDocument> {
		const resume = resumeDocumentSchema.parse(input);
		return db.transaction("rw", db.resumes, db.resumeSummaries, async () => {
			const stored = await db.resumes.get(resume.id);
			if (expected) {
				// A workspace backup can restore different content with the same saved timestamp.
				if (
					stored?.updatedAt !== expected.updatedAt ||
					JSON.stringify(stored) !== JSON.stringify(expected)
				) {
					throw new ResumeSaveConflictError();
				}
			}

			resume.isSample = false;
			const previous = stored?.updatedAt;
			const now = Date.now();
			resume.updatedAt =
				previous === undefined || previous === Number.MAX_SAFE_INTEGER
					? now
					: Math.max(now, previous + 1);
			await db.resumes.put(resume);
			await db.resumeSummaries.put(toResumeSummary(resume));
			return resume;
		});
	},

	async duplicate(id: string, newTitle?: string): Promise<ResumeDocument | undefined> {
		return db.transaction("rw", db.resumes, db.resumeSummaries, async () => {
			const original = await resumeRepository.getById(id);
			if (!original) return undefined;
			const suffix = " (Copy)";

			return resumeRepository.create({
				...original,
				title:
					newTitle ??
					truncateResumeTitle(original.title.trim(), resumeTitleLimit - suffix.length).trimEnd() +
						suffix,
			});
		});
	},

	async remove(id: string): Promise<void> {
		await resumeRepository.removeMany([id]);
	},

	async removeMany(ids: readonly string[]): Promise<number> {
		if (ids.length === 0) return 0;
		return db.transaction(
			"rw",
			db.resumes,
			db.resumeSummaries,
			db.resumeSnapshots,
			db.settings,
			async () => {
				const existingIds = await db.resumes
					.where("id")
					.anyOf([...ids])
					.primaryKeys();
				if (existingIds.length === 0) return 0;
				await db.resumes.bulkDelete(existingIds);
				await db.resumeSummaries.bulkDelete(existingIds);
				await db.resumeSnapshots.where("resumeId").anyOf(existingIds).delete();

				const settings = await settingsRepository.get();
				const removedLastActive =
					settings.lastActiveResumeId !== null && existingIds.includes(settings.lastActiveResumeId);
				if (!settings.hasInitializedWorkspace || removedLastActive) {
					await settingsRepository.update({
						hasInitializedWorkspace: true,
						lastActiveResumeId: removedLastActive ? null : settings.lastActiveResumeId,
					});
				}
				return existingIds.length;
			},
		);
	},

	async importMany(
		inputs: readonly unknown[],
		mode: "merge" | "replace",
		snapshotInputs?: readonly unknown[],
	): Promise<ResumeDocument[]> {
		const { resumes, snapshots } = snapshotInputs
			? snapshotBackupContentsSchema.parse({ resumes: inputs, snapshots: snapshotInputs })
			: { resumes: resumeDocumentSchema.array().parse(inputs), snapshots: [] };

		if (mode === "replace") {
			return db.transaction(
				"rw",
				db.resumes,
				db.resumeSummaries,
				db.resumeSnapshots,
				db.settings,
				async () => {
					await db.resumes.clear();
					await db.resumeSummaries.clear();
					await db.resumeSnapshots.clear();
					await db.resumes.bulkAdd(resumes);
					await db.resumeSummaries.bulkAdd(resumes.map(toResumeSummary));
					await db.resumeSnapshots.bulkAdd(snapshots);

					const settings = await settingsRepository.get();
					const lastActiveResumeId = resumes.some(({ id }) => id === settings.lastActiveResumeId)
						? settings.lastActiveResumeId
						: null;
					await settingsRepository.update({ hasInitializedWorkspace: true, lastActiveResumeId });
					return resumes;
				},
			);
		}

		if (resumes.length === 0) return resumes;

		const tables = snapshots.length
			? [db.resumes, db.resumeSummaries, db.resumeSnapshots]
			: [db.resumes, db.resumeSummaries];
		return db.transaction("rw", tables, async () => {
			const incomingIds = new Set(resumes.map(({ id }) => id));
			const existingIds = await db.resumes
				.where("id")
				.anyOf([...incomingIds])
				.primaryKeys();
			const usedIds = new Set(existingIds);
			const remappedResumeIds = new Map<string, string>();

			for (const resume of resumes) {
				if (usedIds.has(resume.id)) {
					let newId = crypto.randomUUID();
					while (incomingIds.has(newId) || usedIds.has(newId)) {
						newId = crypto.randomUUID();
					}
					remappedResumeIds.set(resume.id, newId);
					resume.id = newId;
					resume.title += " (Imported)";
				}
				usedIds.add(resume.id);
			}

			await db.resumes.bulkAdd(resumes);
			await db.resumeSummaries.bulkAdd(resumes.map(toResumeSummary));

			await addImportedSnapshots(snapshots, remappedResumeIds);
			return resumes;
		});
	},
};
