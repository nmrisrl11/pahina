import { PencilIcon } from "lucide-react";
import { useStore } from "zustand";
import { Accordion } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ContactSection, contactPanelId } from "@/features/editor/contact-section";
import { SummarySection } from "@/features/editor/summary-section";
import { editorStore } from "@/stores/editor-store";

const openByDefault = [contactPanelId];

export function ResumeEditor({ onRename }: { onRename: () => void }) {
	const title = useStore(editorStore, ({ draft }) => draft?.title);
	const sections = useStore(editorStore, ({ draft }) => draft?.sectionOrder);
	const busy = useStore(editorStore, (state) => state.isTransitioning);
	const summary = sections?.find(({ type }) => type === "summary");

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
					{summary && <SummarySection section={summary} />}
				</Accordion>
			</fieldset>
		</section>
	);
}
