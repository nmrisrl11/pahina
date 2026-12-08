import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { measurePageStarts } from "@/features/preview/pagination";
import { loadResumeFonts } from "@/features/preview/resume-fonts";
import { ResumeSheet, type ResumeSheetContent } from "@/features/preview/resume-sheet";

export async function measureExportSheet(resume: ResumeSheetContent, signal: AbortSignal) {
	signal.throwIfAborted();
	const host = document.createElement("div");
	host.inert = true;
	host.setAttribute("aria-hidden", "true");
	Object.assign(host.style, { position: "fixed", top: "0", left: "0", visibility: "hidden" });
	document.body.append(host);
	const root = createRoot(host);
	let onAbort: (() => void) | undefined;
	try {
		const sheetRef = { current: null as HTMLElement | null };
		flushSync(() => root.render(<ResumeSheet ref={sheetRef} resume={resume} />));
		const sheet = sheetRef.current;
		if (!sheet) throw new Error("Could not prepare this resume for PDF.");
		const cancelled = new Promise<never>((_, reject) => {
			onAbort = () => reject(signal.reason);
			signal.addEventListener("abort", onAbort, { once: true });
		});
		await Promise.race([loadResumeFonts(sheet, sheet.textContent ?? ""), cancelled]);
		signal.throwIfAborted();
		return measurePageStarts(sheet);
	} finally {
		if (onAbort) signal.removeEventListener("abort", onAbort);
		root.unmount();
		host.remove();
	}
}
