export async function loadResumeFonts(sheet: HTMLElement, text = "Aa") {
	const style = getComputedStyle(sheet);
	const body = style.fontFamily;
	const heading = style.getPropertyValue("--resume-heading-font").trim();
	const fonts = new Set([
		`400 ${style.fontSize} ${body}`,
		`600 ${style.fontSize} ${body}`,
		`600 ${style.fontSize} ${heading}`,
		`700 ${style.fontSize} ${heading}`,
	]);

	await Promise.all(Array.from(fonts, (font) => document.fonts.load(font, text || "Aa")));
}
