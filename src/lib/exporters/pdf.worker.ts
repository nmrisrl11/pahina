/// <reference lib="webworker" />

import wasmUrl from "@formepdf/core/pkg-web/forme_bg.wasm?url";
import { init, renderDocumentWithLayout } from "@formepdf/core/worker";
import type { FontRegistration } from "@formepdf/react";
import sansBold from "@/lib/exporters/fonts/liberation-sans-bold.ttf?url";
import sansRegular from "@/lib/exporters/fonts/liberation-sans-regular.ttf?url";
import serifBold from "@/lib/exporters/fonts/liberation-serif-bold.ttf?url";
import {
	createPdfDocument,
	getCjkCodePoints,
	requireReadablePdf,
	type PdfRequest,
	type PdfWorkerResult,
} from "@/lib/exporters/pdf-document";

declare const self: DedicatedWorkerGlobalScope;

async function loadFont(
	url: string,
	family: string,
	fontWeight: number,
): Promise<FontRegistration> {
	const response = await fetch(url);
	if (!response.ok) throw new Error("A PDF font could not be loaded.");
	return { family, fontWeight, src: new Uint8Array(await response.arrayBuffer()) };
}

self.onmessage = async ({ data }: MessageEvent<PdfRequest>) => {
	try {
		const includesSerif = data.appearance.preset === "editorial-serif";
		const codePoints = getCjkCodePoints(JSON.stringify(data.content));
		const [baseFonts, fallback] = await Promise.all([
			Promise.all([
				loadFont(sansRegular, "Liberation Sans", 400),
				loadFont(sansBold, "Liberation Sans", 700),
				...(includesSerif ? [loadFont(serifBold, "Liberation Serif", 700)] : []),
			]),
			codePoints.size
				? import("./pdf-cjk-fonts").then(({ loadCjkFonts }) => loadCjkFonts(codePoints))
				: [],
			init(new URL(wasmUrl, self.location.href)),
		]);
		const rendered = await renderDocumentWithLayout(
			createPdfDocument(
				data,
				[...baseFonts, ...fallback],
				fallback.map(({ family }) => family),
			),
			{ auditContent: true },
		);
		const pdf = requireReadablePdf(rendered);
		self.postMessage({ pdf } satisfies PdfWorkerResult, [pdf]);
	} catch {
		self.postMessage({ pdf: null } satisfies PdfWorkerResult);
	}
};
