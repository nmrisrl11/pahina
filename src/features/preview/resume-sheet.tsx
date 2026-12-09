import { memo, type Ref } from "react";
import { DocumentSheet } from "@/features/preview/document-sheet";
import {
	SheetCustom,
	SheetEducation,
	SheetExperience,
	SheetProjects,
	SheetSkills,
	SheetSummary,
} from "@/features/preview/sheet-sections";
import { documentSectionTitle } from "@/lib/resume-document";
import type { ResumeContent, ResumeSectionConfig } from "@/schemas/resume-schema";

export type ResumeSheetContent = Omit<ResumeContent, "title" | "coverLetter" | "coverLetters">;

function renderSection(section: ResumeSectionConfig, resume: ResumeSheetContent) {
	if (!section.visible) return null;
	const { id, type } = section;
	const title = documentSectionTitle(section);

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
	return (
		<DocumentSheet
			ref={ref}
			basics={resume.basics}
			appearance={resume.appearance}
			label="Resume sheet"
		>
			{resume.sectionOrder.map((section) => renderSection(section, resume))}
		</DocumentSheet>
	);
});
