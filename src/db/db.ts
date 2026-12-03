import Dexie, { type Table } from "dexie";
import type { ResumeDocument } from "@/schemas/resume-schema";
import type { AppSettingsRecord } from "@/schemas/settings-schema";

export class PahinaDatabase extends Dexie {
	resumes!: Table<ResumeDocument, string>;
	settings!: Table<AppSettingsRecord, string>;

	constructor(name = "PahinaDatabase") {
		super(name);

		this.version(1).stores({
			resumes: "id, title, updatedAt, createdAt",
			settings: "id",
		});
	}
}

const auditDatabase =
	import.meta.env.DEV && globalThis.location?.pathname === "/dev/ui-audit.html"
		? `PahinaUiAudit:${new URLSearchParams(location.search).get("data") ?? "demo"}`
		: undefined;

export const db = new PahinaDatabase(auditDatabase);
