import { db } from "@/db/db";
import {
	resumeRepository,
	ResumeSaveConflictError,
	ResumeUnavailableError,
} from "@/db/repositories/resume-repository";
import {
	countResumeTitleCharacters,
	resumeTitleLimit,
	truncateResumeTitle,
	type ResumeDocument,
} from "@/schemas/resume-schema";
import { resumeSnapshotSchema, snapshotNameSchema } from "@/schemas/resume-snapshot-schema";
import { displayResumeTitle } from "@/lib/resume-text";

export const resumeSnapshotRepository = {
	async list(resumeId: string) {
		return db.resumeSnapshots.where("resumeId").equals(resumeId).reverse().sortBy("createdAt");
	},

	async create(name: string, resume: ResumeDocument) {
		const snapshot = resumeSnapshotSchema.parse({
			id: crypto.randomUUID(),
			resumeId: resume.id,
			name: snapshotNameSchema.parse(name),
			createdAt: Date.now(),
			resume,
		});
		await db.transaction("rw", db.resumes, db.resumeSnapshots, async () => {
			const current = await db.resumes.get(resume.id);
			if (!current) throw new ResumeUnavailableError();
			if (JSON.stringify(current) !== JSON.stringify(resume)) throw new ResumeSaveConflictError();
			await db.resumeSnapshots.add(snapshot);
		});
		return snapshot;
	},

	async restoreAsCopy(resumeId: string, snapshotId: string) {
		return db.transaction("rw", db.resumeSnapshots, db.resumes, db.resumeSummaries, async () => {
			const snapshot = await db.resumeSnapshots.get(snapshotId);
			if (!snapshot || snapshot.resumeId !== resumeId) {
				throw new Error("This snapshot is no longer available.");
			}
			const suffix = ` (${snapshot.name})`;
			const title = truncateResumeTitle(
				displayResumeTitle(snapshot.resume.title),
				resumeTitleLimit - countResumeTitleCharacters(suffix),
			).trimEnd();
			return resumeRepository.create({ ...snapshot.resume, title: title + suffix });
		});
	},

	async remove(resumeId: string, snapshotId: string) {
		await db.transaction("rw", db.resumeSnapshots, async () => {
			const snapshot = await db.resumeSnapshots.get(snapshotId);
			if (snapshot?.resumeId === resumeId) await db.resumeSnapshots.delete(snapshotId);
		});
	},
};
