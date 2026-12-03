import Dexie, { type Table } from "dexie";
import type { ResumeDocument } from "@/schemas/resume-schema";
import type { AppSettingsRecord } from "@/schemas/settings-schema";

export class PahinaDatabase extends Dexie {
	resumes!: Table<ResumeDocument, string>;
	settings!: Table<AppSettingsRecord, string>;

	constructor() {
		super("PahinaDatabase");

		this.version(1).stores({
			resumes: "id, title, updatedAt, createdAt",
			settings: "id",
		});
	}
}

export const db = new PahinaDatabase();
