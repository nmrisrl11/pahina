export function getResumeLinkHref(input: string): string | undefined {
	const value = input.trim();
	if (/[\s\\]/u.test(value)) return undefined;

	try {
		if (/^https:\/\/[^/?#]/iu.test(value)) {
			return new URL(value).href;
		}

		if (/^mailto:/iu.test(value)) {
			const url = new URL(value);
			const recipients = decodeURIComponent(url.pathname).split(",");
			if (recipients.every((recipient) => /^[^@/\s]+@[^@/\s]+$/u.test(recipient))) return url.href;
		}
	} catch {
		return undefined;
	}
}
