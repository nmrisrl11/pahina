export function downloadBlob(blob: Blob, filename: string) {
	const link = document.createElement("a");
	const url = URL.createObjectURL(blob);
	try {
		link.href = url;
		link.download = filename;
		document.body.append(link);
		link.click();
	} finally {
		link.remove();
		// The browser may start reading the blob after the click handler returns.
		setTimeout(() => URL.revokeObjectURL(url), 1_000);
	}
}
