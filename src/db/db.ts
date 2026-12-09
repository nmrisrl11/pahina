import Dexie, { type Table } from "dexie";
import type { ResumeDocument } from "@/schemas/resume-schema";
import type { ResumeSnapshot } from "@/schemas/resume-snapshot-schema";
import type { AppSettingsRecord } from "@/schemas/settings-schema";

export type ResumeSummary = Pick<ResumeDocument, "id" | "title" | "updatedAt" | "isSample">;

export function toResumeSummary({ id, title, updatedAt, isSample }: ResumeDocument): ResumeSummary {
	return { id, title, updatedAt, isSample };
}

export class PahinaDatabase extends Dexie {
	resumes!: Table<ResumeDocument, string>;
	resumeSummaries!: Table<ResumeSummary, string>;
	resumeSnapshots!: Table<ResumeSnapshot, string>;
	settings!: Table<AppSettingsRecord, string>;

	constructor(name = "PahinaDatabase") {
		super(name);

		this.version(1).stores({
			resumes: "id, title, updatedAt, createdAt",
			settings: "id",
		});
		this.version(2)
			.stores({ resumeSummaries: "id, updatedAt" })
			.upgrade(async (transaction) => {
				const summaries: ResumeSummary[] = [];
				await transaction.table<ResumeDocument>("resumes").each((resume) => {
					summaries.push(toResumeSummary(resume));
				});
				await transaction.table<ResumeSummary>("resumeSummaries").bulkAdd(summaries);
			});
		this.version(3).stores({ resumeSnapshots: "id, resumeId" });
	}
}

const auditDatabase =
	import.meta.env.DEV && globalThis.location?.pathname === "/dev/ui-audit.html"
		? `PahinaUiAudit:${new URLSearchParams(location.search).get("data") ?? "demo"}`
		: undefined;

export const db = new PahinaDatabase(auditDatabase);
