export function splitInlineBold(text: string): string[] {
	return text.split(/\*\*([^*]+)\*\*/gu);
}

export function stripInlineBold(text: string): string {
	return text.includes("**") ? splitInlineBold(text).join("") : text;
}
