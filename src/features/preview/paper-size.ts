import type { PaperSize } from "@/schemas/resume-schema";

const pixelsPerInch = 96;
const pixelsPerMillimeter = pixelsPerInch / 25.4;

export const paperDimensions: Record<PaperSize, { width: number; height: number }> = {
	a4: { width: 210 * pixelsPerMillimeter, height: 297 * pixelsPerMillimeter },
	letter: { width: 8.5 * pixelsPerInch, height: 11 * pixelsPerInch },
};
