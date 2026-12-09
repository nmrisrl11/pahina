import type { ResumeExporter } from "@/lib/exporters/types";
import { resumeExportFilename, sanitizeExportStem } from "@/lib/filename";

let finishPreviousPrint: (() => void) | undefined;

export const printExporter: ResumeExporter = {
	id: "browser-print",
	label: "Export PDF",
	async export(resume, { filename, pageBreaks }) {
		finishPreviousPrint?.();

		const targets: Element[] = [];
		if (pageBreaks?.length && pageBreaks.every((index) => index !== null)) {
			const blocks = document.querySelectorAll(
				'#resume-preview-scroll [data-resume-sheet="true"] [data-resume-block]',
			);
			for (const index of pageBreaks) {
				const block = blocks[index];
				if (!block) continue;
				const target = block.matches('[data-resume-block="heading"]')
					? (block.parentElement ?? block)
					: block;
				target.setAttribute("data-resume-print-break", "");
				targets.push(target);
			}
		}
		const previousTitle = document.title;
		const defaultTitle = resumeExportFilename(resume, "pdf").slice(0, -4);
		const title = sanitizeExportStem(filename.replace(/\.pdf$/iu, "")) || defaultTitle;
		function finish() {
			window.removeEventListener("afterprint", finish);
			for (const target of targets) target.removeAttribute("data-resume-print-break");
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
