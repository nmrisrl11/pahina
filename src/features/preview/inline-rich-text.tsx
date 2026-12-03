import { splitInlineBold } from "@/lib/resume-text";

export function InlineRichText({ text }: { text: string }) {
	if (!text.includes("**")) return text;

	return splitInlineBold(text).map((part, index) =>
		index % 2 === 1 ? <strong key={index}>{part}</strong> : part,
	);
}
