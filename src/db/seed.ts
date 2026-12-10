import { createSampleResume } from "@/data/sample-resume";
import { db, toResumeSummary } from "@/db/db";
import { settingsRepository } from "@/db/repositories/settings-repository";
import { resumeDocumentSchema, type ResumeDocument } from "@/schemas/resume-schema";

export async function seedInitialResume(): Promise<ResumeDocument | undefined> {
	if ((await settingsRepository.get()).hasInitializedWorkspace) return undefined;

	return db.transaction("rw", db.resumes, db.resumeSummaries, db.settings, async () => {
		const settings = await settingsRepository.get();
		if (settings.hasInitializedWorkspace) return undefined;

		if ((await db.resumes.count()) > 0) {
			if (!settings.hasInitializedWorkspace) {
				await settingsRepository.update({ hasInitializedWorkspace: true });
			}
			return undefined;
		}

		return writeSample();
	});
}

export function addSampleResume(): Promise<ResumeDocument> {
	return db.transaction("rw", db.resumes, db.resumeSummaries, db.settings, writeSample);
}

async function writeSample() {
	const sample = resumeDocumentSchema.parse(createSampleResume());
	await db.resumes.add(sample);
	await db.resumeSummaries.add(toResumeSummary(sample));
	await settingsRepository.update({
		hasInitializedWorkspace: true,
		lastActiveResumeId: sample.id,
	});
	return sample;
}
