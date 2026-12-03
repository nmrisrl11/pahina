import { PencilIcon } from "lucide-react";
import { useStore } from "zustand";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ContactSection, contactPanelId } from "@/features/editor/contact-section";
import {
	EducationSection,
	ExperienceSection,
	SkillsSection,
} from "@/features/editor/core-sections";
import { SummarySection } from "@/features/editor/summary-section";
import {
	coreSectionTitles,
	type CoreSectionType,
	type ResumeSectionConfig,
} from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

const openByDefault = [contactPanelId];
const coreEditors = {
	summary: SummarySection,
	experience: ExperienceSection,
	skills: SkillsSection,
	education: EducationSection,
};
const coreTypes = Object.keys(coreSectionTitles) as CoreSectionType[];
const missingCore = Object.fromEntries(
	coreTypes.map((type) => [type, { id: "", title: coreSectionTitles[type], type, visible: false }]),
) as Record<CoreSectionType, ResumeSectionConfig>;

export function ResumeEditor({ onRename }: { onRename: () => void }) {
	const title = useStore(editorStore, ({ draft }) => draft?.title);
	const sections = useStore(editorStore, ({ draft }) => draft?.sectionOrder);
	const busy = useStore(editorStore, (state) => state.isTransitioning);

	return (
		<section
			className="mx-auto flex w-full max-w-xl flex-col gap-5"
			aria-labelledby="resume-heading"
		>
			<div className="flex items-start justify-between gap-3">
				<h1
					id="resume-heading"
					className="min-w-0 font-display text-4xl leading-tight wrap-anywhere sm:text-5xl"
				>
					{title}
				</h1>
				<Button
					id="editor-rename"
					variant="ghost"
					size="icon"
					disabled={busy}
					aria-label="Rename active resume"
					onClick={onRename}
				>
					<PencilIcon />
				</Button>
			</div>
			<fieldset disabled={busy} className="min-w-0">
				<legend className="sr-only">Resume editor</legend>
				<Accordion type="multiple" defaultValue={openByDefault} className="border-t">
					<ContactSection />
					{coreTypes.map((type) => {
						const Editor = coreEditors[type];
						const section = sections?.find((item) => item.type === type) ?? missingCore[type];
						return <Editor key={type} section={section} />;
					})}
				</Accordion>
			</fieldset>
		</section>
	);
}
