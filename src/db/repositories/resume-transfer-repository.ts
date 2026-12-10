import { db } from "@/db/db";
import { addImportedSnapshots, resumeRepository } from "@/db/repositories/resume-repository";
import { displayResumeTitle } from "@/lib/resume-text";
import { snapshotBackupContentsSchema } from "@/schemas/backup-schema";
import {
	resumeTitleLimit,
	truncateResumeTitle,
	type ResumeDocument,
} from "@/schemas/resume-schema";
import type { ResumeSnapshot } from "@/schemas/resume-snapshot-schema";
import { transferResumesSchema } from "@/schemas/resume-transfer-schema";

export type TransferDecision = "keep-local" | "keep-incoming" | "keep-both";
export type TransferReview = {
	incoming: ResumeDocument;
	local: ResumeDocument | undefined;
	kind: "new" | "identical" | "conflict";
	snapshots: ResumeSnapshot[];
	newSnapshots: ResumeSnapshot[];
};

function documentContent({
	id: _id,
	createdAt: _created,
	updatedAt: _updated,
	isSample: _sample,
	schemaVersion: _version,
	...content
}: ResumeDocument) {
	return JSON.stringify(content);
}

export class TransferReviewChangedError extends Error {
	constructor() {
		super("The Library changed during review. Review the updated conflicts before importing.");
	}
}

function snapshotContent({ name, createdAt, resume }: ResumeSnapshot) {
	return JSON.stringify([name, createdAt, resume]);
}

function groupSnapshots(snapshots: ResumeSnapshot[]) {
	const grouped = new Map<string, ResumeSnapshot[]>();
	for (const snapshot of snapshots) {
		const history = grouped.get(snapshot.resumeId);
		if (history) history.push(snapshot);
		else grouped.set(snapshot.resumeId, [snapshot]);
	}
	return grouped;
}

export async function reviewResumeTransfer(
	resumes: ResumeDocument[],
	snapshots: ResumeSnapshot[] = [],
): Promise<TransferReview[]> {
	const incoming = transferResumesSchema.parse(resumes);
	const ids = incoming.map(({ id }) => id);
	const incomingHistory = groupSnapshots(snapshots);
	const local = snapshots.length
		? await resumeRepository.readBackup(ids)
		: { resumes: await resumeRepository.getByIds(ids), snapshots: [] };
	const localResumes = new Map(
		local.resumes.flatMap((resume) => (resume ? [[resume.id, resume]] : [])),
	);
	const localHistory = groupSnapshots(local.snapshots);
	return incoming.map((resume) => {
		const stored = localResumes.get(resume.id);
		const history = incomingHistory.get(resume.id) ?? [];
		const saved = new Set(localHistory.get(resume.id)?.map(snapshotContent));
		return {
			incoming: resume,
			local: stored,
			kind: !stored
				? "new"
				: documentContent(stored) === documentContent(resume)
					? "identical"
					: "conflict",
			snapshots: history,
			newSnapshots: history.filter((snapshot) => !saved.has(snapshotContent(snapshot))),
		};
	});
}

export async function importResumeTransfer(
	review: readonly TransferReview[],
	decisions: ReadonlyMap<string, TransferDecision>,
) {
	const { resumes, snapshots } = snapshotBackupContentsSchema.parse({
		resumes: review.map(({ incoming }) => incoming),
		snapshots: review.flatMap(({ snapshots }) => snapshots),
	});
	return db.transaction("rw", db.resumes, db.resumeSummaries, db.resumeSnapshots, async () => {
		const latest = await reviewResumeTransfer(resumes, snapshots);
		if (
			review.some(
				({ local, newSnapshots }, index) =>
					JSON.stringify(local) !== JSON.stringify(latest[index].local) ||
					newSnapshots.map(({ id }) => id).join() !==
						latest[index].newSnapshots.map(({ id }) => id).join(),
			)
		) {
			throw new TransferReviewChangedError();
		}

		const newResumes = latest.filter(({ kind }) => kind === "new").map(({ incoming }) => incoming);
		await resumeRepository.importMany(newResumes, "merge");
		const importedSnapshots: ResumeSnapshot[] = [];
		const remappedResumeIds = new Map<string, string>();
		let imported = 0;
		for (const { incoming: resume, local, kind, snapshots, newSnapshots } of latest) {
			if (!local) {
				importedSnapshots.push(...snapshots);
				continue;
			}
			if (kind === "identical") {
				importedSnapshots.push(...newSnapshots);
				continue;
			}
			switch (decisions.get(resume.id)) {
				case "keep-local":
					break;
				case "keep-incoming":
					await resumeRepository.save({ ...resume, createdAt: local.createdAt }, local);
					importedSnapshots.push(...newSnapshots);
					imported++;
					break;
				case "keep-both": {
					const suffix = " (Received)";
					const title = truncateResumeTitle(
						displayResumeTitle(resume.title),
						resumeTitleLimit - suffix.length,
					).trimEnd();
					const copy = await resumeRepository.create({ ...resume, title: title + suffix });
					remappedResumeIds.set(resume.id, copy.id);
					importedSnapshots.push(...snapshots);
					imported++;
					break;
				}
				default:
					throw new Error("Choose what to keep for every conflict.");
			}
		}
		await addImportedSnapshots(importedSnapshots, remappedResumeIds);
		return { resumes: imported + newResumes.length, snapshots: importedSnapshots.length };
	});
}
