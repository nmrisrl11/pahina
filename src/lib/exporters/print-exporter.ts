import type { ResumeExporter } from "@/lib/exporters/types";
import { resumeExportFilename, sanitizeExportStem } from "@/lib/filename";

let finishPreviousPrint: (() => void) | undefined;

export const printExporter: ResumeExporter = {
	id: "browser-print",
	label: "Export PDF",
	async export(resume, { filename }) {
		finishPreviousPrint?.();

		const previousTitle = document.title;
		const defaultTitle = resumeExportFilename(resume, "pdf").slice(0, -4);
		const title = sanitizeExportStem(filename.replace(/\.pdf$/iu, "")) || defaultTitle;
		function finish() {
			window.removeEventListener("afterprint", finish);
			if (document.title === title) document.title = previousTitle;
			finishPreviousPrint = undefined;
		}

		document.title = title;
		finishPreviousPrint = finish;
		window.addEventListener("afterprint", finish, { once: true });

		try {
			window.print();
		} catch (error) {
			finish();
			throw error;
		}
	},
};
