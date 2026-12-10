/// <reference lib="webworker" />

import wasmUrl from "@formepdf/core/pkg-web/forme_bg.wasm?url";
import { init, renderDocumentWithLayout } from "@formepdf/core/worker";
import type { FontRegistration } from "@formepdf/react";
import initBrotli, { decompress } from "brotli-dec-wasm/web";
import brotliDecoderUrl from "brotli-dec-wasm/web/bg.wasm?url";
import sansBold from "@/lib/exporters/fonts/liberation-sans-bold.ttf.gzip?url";
import sansRegular from "@/lib/exporters/fonts/liberation-sans-regular.ttf.gzip?url";
import serifBold from "@/lib/exporters/fonts/liberation-serif-bold.ttf.gzip?url";
import { loadPdfFontBytes } from "@/lib/exporters/pdf-font-bytes";
import {
	createPdfDocument,
	getCjkCodePoints,
	requireReadablePdf,
	type PdfRequest,
	type PdfWorkerResult,
} from "@/lib/exporters/pdf-document";

import compressedRendererUrl from "@/lib/exporters/renderer/forme.wasm.brotli?url";

declare const self: DedicatedWorkerGlobalScope;

let renderer: Promise<void> | undefined;

async function loadRendererBytes() {
	const [response] = await Promise.all([
		fetch(compressedRendererUrl),
		initBrotli({ module_or_path: new URL(brotliDecoderUrl, self.location.href) }),
	]);
	if (!response.ok) throw new Error("The compressed PDF renderer download failed.");
	return decompress(new Uint8Array(await response.arrayBuffer()));
}

function initializeRenderer() {
	// Retain the original URL as a fallback if the compressed assets cannot be loaded.
	return (renderer ??= loadRendererBytes()
		.catch(() => new URL(wasmUrl, self.location.href))
		.then((module) => init(module)));
}

const baseFonts = new Map<string, Promise<FontRegistration>>();

function loadFont(url: string, family: string, fontWeight: number): Promise<FontRegistration> {
	let font = baseFonts.get(url);
	if (!font) {
		font = loadPdfFontBytes(url).then((src) => ({ family, fontWeight, src }));
		baseFonts.set(url, font);
	}
	return font;
}

self.onmessage = async ({ data }: MessageEvent<PdfRequest>) => {
	try {
		const includesSerif = data.appearance.preset === "editorial-serif";
		const codePoints = getCjkCodePoints(JSON.stringify(data.content) + (data.coverLetter ?? ""));
		const [baseFonts, fallback] = await Promise.all([
			Promise.all([
				loadFont(sansRegular, "Liberation Sans", 400),
				loadFont(sansBold, "Liberation Sans", 700),
				...(includesSerif ? [loadFont(serifBold, "Liberation Serif", 700)] : []),
			]),
			codePoints.size
				? import("./pdf-cjk-fonts").then(({ loadCjkFonts }) => loadCjkFonts(codePoints))
				: [],
			initializeRenderer(),
		]);
		const rendered = await renderDocumentWithLayout(
			createPdfDocument(
				data,
				[...baseFonts, ...fallback],
				fallback.map(({ family }) => family),
			),
			{ auditContent: true },
		);
		if (data.pageBreaks && rendered.layout.pages.length !== data.pageBreaks.length + 1) {
			self.postMessage({ pdf: null, pageMismatch: true } satisfies PdfWorkerResult);
			return;
		}
		const pdf = requireReadablePdf(rendered);
		self.postMessage({ pdf } satisfies PdfWorkerResult, [pdf]);
	} catch {
		self.postMessage({ pdf: null } satisfies PdfWorkerResult);
	}
};
