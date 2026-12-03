import { memo, type Ref } from "react";
import {
	SheetCustom,
	SheetEducation,
	SheetExperience,
	SheetHeader,
	SheetProjects,
	SheetSkills,
	SheetSummary,
} from "@/features/preview/sheet-sections";
import {
	coreSectionTitles,
	isCoreSectionType,
	type ResumeContent,
	type ResumeSectionConfig,
} from "@/schemas/resume-schema";

export type ResumeSheetContent = Omit<ResumeContent, "title">;

const optionalTitles = {
	projects: "Projects",
	certifications: "Certifications",
	languages: "Languages",
	custom: "Additional Information",
};

function renderSection(section: ResumeSectionConfig, resume: ResumeSheetContent) {
	if (!section.visible) return null;
	const { id, type } = section;
	const title =
		section.title.trim() ||
		(isCoreSectionType(type) ? coreSectionTitles[type] : optionalTitles[type]);

	switch (type) {
		case "summary":
			return <SheetSummary key={id} title={title} text={resume.summary} />;
		case "experience":
			return <SheetExperience key={id} title={title} items={resume.experience} />;
		case "skills":
			return <SheetSkills key={id} title={title} items={resume.skills} />;
		case "education":
			return <SheetEducation key={id} title={title} items={resume.education} />;
		case "projects":
			return <SheetProjects key={id} title={title} items={resume.projects} />;
		default:
			return Object.hasOwn(resume.customSections, id) ? (
				<SheetCustom key={id} title={title} items={resume.customSections[id]} />
			) : null;
	}
}

export const ResumeSheet = memo(function ResumeSheet({
	resume,
	ref,
}: {
	resume: ResumeSheetContent;
	ref?: Ref<HTMLElement>;
}) {
	const { paperSize, margin, density, preset } = resume.appearance;
	return (
		<article
			ref={ref}
			className="resume-sheet"
			data-resume-sheet="true"
			data-paper-size={paperSize}
			data-sheet-margin={margin}
			data-sheet-density={density}
			data-sheet-preset={preset}
			aria-label="Resume sheet"
		>
			<SheetHeader basics={resume.basics} />
			{resume.sectionOrder.map((section) => renderSection(section, resume))}
		</article>
	);
});
