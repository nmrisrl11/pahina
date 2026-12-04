import { bulletListScope } from "@/features/editor/bullet-editor";
import {
	contactFieldId,
	contactLinksScope,
	contactPanelId,
} from "@/features/editor/contact-section";
import { editorId } from "@/features/editor/editor-controls";
import { entryFieldId } from "@/features/editor/entry-fields";
import { sectionListScope, sectionPanelId } from "@/features/editor/section-editor";
import { summaryFieldId } from "@/features/editor/summary-section";
import type { AtsFinding } from "@/lib/ats-checker";
import type { ResumeContent } from "@/schemas/resume-schema";
import type { EditorFocusTarget } from "@/stores/ui-store";

export function findingEditorTarget(
	finding: AtsFinding,
	draft: ResumeContent,
	resumeId: string,
): EditorFocusTarget | undefined {
	if (finding.check === "invalid-email") {
		return { resumeId, panelId: contactPanelId, fieldId: contactFieldId("email") };
	}
	if (finding.check === "missing-contact") {
		const key = (["fullName", "email", "location"] as const).find(
			(field) => !draft.basics[field].trim(),
		);
		if (key) return { resumeId, panelId: contactPanelId, fieldId: contactFieldId(key) };
	}

	const { sectionId, entryId, itemId } = finding.target ?? {};
	if (finding.check === "invalid-link" && !sectionId && itemId) {
		return {
			resumeId,
			panelId: contactPanelId,
			fieldId: entryFieldId(contactLinksScope, itemId, "url"),
		};
	}

	const section = sectionId ? draft.sectionOrder.find(({ id }) => id === sectionId) : undefined;
	if (!section) return;
	const panelId = sectionPanelId(section);
	if (finding.check === "summary-length") return { resumeId, panelId, fieldId: summaryFieldId };
	if (!entryId) return { resumeId, panelId };

	const scope = sectionListScope(section);
	const rowId = editorId("row", scope, entryId);
	if (finding.check === "dense-bullet" && itemId) {
		return {
			resumeId,
			panelId,
			rowId,
			fieldId: entryFieldId(bulletListScope(scope, entryId), itemId, "text"),
		};
	}
	const field = finding.check === "invalid-link" ? "url" : "role";
	return { resumeId, panelId, rowId, fieldId: entryFieldId(scope, entryId, field) };
}
