import { db } from "@/db/db";
import { resumeRepository } from "@/db/repositories/resume-repository";
import { displayResumeTitle } from "@/lib/resume-text";
import {
	resumeTitleLimit,
	truncateResumeTitle,
	type ResumeDocument,
} from "@/schemas/resume-schema";
import { transferResumesSchema } from "@/schemas/resume-transfer-schema";

export type TransferDecision = "keep-local" | "keep-incoming" | "keep-both";
export type TransferReview = {
	incoming: ResumeDocument;
	local: ResumeDocument | undefined;
	kind: "new" | "identical" | "conflict";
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

export async function reviewResumeTransfer(resumes: ResumeDocument[]): Promise<TransferReview[]> {
	const incoming = transferResumesSchema.parse(resumes);
	const locals = await resumeRepository.getByIds(incoming.map(({ id }) => id));
	return incoming.map((resume, index) => {
		const local = locals[index];
		return {
			incoming: resume,
			local,
			kind: !local
				? "new"
				: documentContent(local) === documentContent(resume)
					? "identical"
					: "conflict",
		};
	});
}

export async function importResumeTransfer(
	review: readonly TransferReview[],
	decisions: ReadonlyMap<string, TransferDecision>,
) {
	const incoming = transferResumesSchema.parse(review.map(({ incoming }) => incoming));
	return db.transaction("rw", db.resumes, db.resumeSummaries, async () => {
		const latest = await resumeRepository.getByIds(incoming.map(({ id }) => id));
		if (
			review.some(({ local }, index) => JSON.stringify(local) !== JSON.stringify(latest[index]))
		) {
			throw new TransferReviewChangedError();
		}

		const newResumes: ResumeDocument[] = [];
		let imported = 0;
		for (const [index, resume] of incoming.entries()) {
			const { local, kind } = review[index];
			if (!local) {
				newResumes.push(resume);
				continue;
			}
			if (kind === "identical") continue;
			switch (decisions.get(resume.id)) {
				case "keep-local":
					break;
				case "keep-incoming":
					await resumeRepository.save({ ...resume, createdAt: local.createdAt }, local);
					imported++;
					break;
				case "keep-both": {
					const suffix = " (Received)";
					const title = truncateResumeTitle(
						displayResumeTitle(resume.title),
						resumeTitleLimit - suffix.length,
					).trimEnd();
					await resumeRepository.create({ ...resume, title: title + suffix });
					imported++;
					break;
				}
				default:
					throw new Error("Choose what to keep for every conflict.");
			}
		}
		await resumeRepository.importMany(newResumes, "merge");
		return imported + newResumes.length;
	});
}
