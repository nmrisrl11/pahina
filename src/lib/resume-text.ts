export const summaryWordLimit = 75;

export function displayResumeTitle(title: string) {
	return title.trim() ? title : "Untitled resume";
}

const wordSegmenter =
	typeof Intl.Segmenter === "function"
		? new Intl.Segmenter("en", { granularity: "word" })
		: undefined;

export function countResumeWords(text: string, stopAfter = Infinity): number {
	let count = 0;
	if (!wordSegmenter) {
		for (const _word of text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu)) {
			if (++count > stopAfter) break;
		}
	} else {
		for (const { isWordLike } of wordSegmenter.segment(text)) {
			if (isWordLike && ++count > stopAfter) break;
		}
	}
	return count;
}

export function countResumeCharacters(text: string, stopAfter = Infinity): number {
	let count = 0;
	for (const _character of text) {
		if (++count > stopAfter) break;
	}
	return count;
}

export function splitInlineBold(text: string): string[] {
	return text.split(/\*\*([^*]+)\*\*/gu);
}

export function stripInlineBold(text: string): string {
	return text.includes("**") ? splitInlineBold(text).join("") : text;
}
