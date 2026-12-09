import { downloadBlob } from "@/lib/exporters/download";
import type { ResumeFileExporter } from "@/lib/exporters/types";
import { serializeResumeText } from "@/lib/resume-plain-text";
import type { ResumeContent } from "@/schemas/resume-schema";

export { serializeResumeText };

async function createBlob(resume: ResumeContent) {
	return new Blob([serializeResumeText(resume)], { type: "text/plain;charset=utf-8" });
}

export const textExporter: ResumeFileExporter = {
	id: "text",
	label: "Plain text (.txt)",
	createBlob,
	async export(resume, { filename }) {
		downloadBlob(await createBlob(resume), filename);
	},
};
