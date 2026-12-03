import { useDeferredValue, useMemo } from "react";
import { useStore } from "zustand";
import { FieldGroup } from "@/components/ui/field";
import { editorId, EditorField } from "@/features/editor/editor-controls";
import { SectionEditor } from "@/features/editor/section-editor";
import { countResumeCharacters, countResumeWords, summaryWordLimit } from "@/lib/resume-text";
import type { ResumeSectionConfig } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";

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
	const counter = (
		<>
			{words} {words === 1 ? "word" : "words"} · {characters}{" "}
			{characters === 1 ? "character" : "characters"}
			{words > summaryWordLimit ? ` · Aim for about ${summaryWordLimit} words.` : ""}
		</>
	);

	return (
		<SectionEditor section={section}>
			<FieldGroup>
				<EditorField
					id={summaryFieldId}
					label="Professional summary"
					value={summary}
					update={setSummary}
					multiline="long"
					description={counter}
				/>
			</FieldGroup>
		</SectionEditor>
	);
}
