import { useDeferredValue, useMemo } from "react";
import { useStore } from "zustand";
import { FieldGroup } from "@/components/ui/field";
import {
	editorId,
	EditorField,
	EditorPanel,
	VisibilityButton,
} from "@/features/editor/editor-controls";
import { countResumeCharacters, countResumeWords, summaryWordLimit } from "@/lib/resume-text";
import type { ResumeSectionConfig } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

export const editorSectionPanelId = (id: string) => editorId("panel", "section", id);
export const summaryFieldId = editorId("field", "summary");
const setSummary = (value: string) => editorStore.getState().setSummary(value);

export function SummarySection({ section }: { section: ResumeSectionConfig }) {
	const summary = useStore(editorStore, ({ draft }) => draft?.summary ?? "");
	const deferred = useDeferredValue(summary);
	const { words, characters } = useMemo(
		() => ({
			words: countResumeWords(deferred),
			characters: countResumeCharacters(deferred),
		}),
		[deferred],
	);
	const title = section.title.trim() || "Summary";
	const counter = (
		<>
			{words} {words === 1 ? "word" : "words"} · {characters}{" "}
			{characters === 1 ? "character" : "characters"}
			{words > summaryWordLimit ? ` · Aim for about ${summaryWordLimit} words.` : ""}
		</>
	);

	return (
		<EditorPanel
			sectionId={editorSectionPanelId(section.id)}
			title={title}
			actions={
				<VisibilityButton
					label={title}
					visible={section.visible}
					onToggle={() => editorStore.getState().toggleSection(section.id)}
				/>
			}
		>
			<FieldGroup>
				<EditorField
					id={summaryFieldId}
					label="Professional summary"
					value={summary}
					update={setSummary}
					multiline
					description={counter}
				/>
			</FieldGroup>
		</EditorPanel>
	);
}
