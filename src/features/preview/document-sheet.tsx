import type { ReactNode, Ref } from "react";
import { SheetHeader } from "@/features/preview/sheet-sections";
import type { ResumeAppearance, ResumeBasics } from "@/schemas/resume-schema";

export function DocumentSheet({
	basics,
	appearance,
	label,
	ref,
	children,
}: {
	basics: ResumeBasics;
	appearance: ResumeAppearance;
	label: string;
	ref?: Ref<HTMLElement>;
	children: ReactNode;
}) {
	const { paperSize, margin, density, preset, template } = appearance;
	return (
		<article
			ref={ref}
			className="resume-sheet"
			data-resume-sheet="true"
			data-paper-size={paperSize}
			data-sheet-margin={margin}
			data-sheet-density={density}
			data-sheet-preset={preset}
			data-sheet-template={template}
			aria-label={label}
		>
			<SheetHeader basics={basics} />
			{children}
		</article>
	);
}
