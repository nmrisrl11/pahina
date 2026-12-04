import { type FormEvent, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useEditorFocus } from "@/features/editor/editor-controls";
import { jobKeywordLimit, matchJobKeywords } from "@/lib/job-keyword-matcher";
import { jobDescriptionSchema } from "@/schemas/job-description-schema";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const descriptionId = "job-keywords-description";
const resultsId = "job-keywords-results";

function KeywordList({ title, terms, empty }: { title: string; terms: string[]; empty: string }) {
	return (
		<section className="flex min-w-0 flex-col gap-2" aria-label={title}>
			<h3 className="text-sm font-medium">{title}</h3>
			{terms.length ? (
				<ul className="flex flex-wrap gap-1.5" role="list">
					{terms.map((term) => (
						<li key={term} className="min-w-0 rounded-md bg-muted px-2 py-1 text-xs wrap-anywhere">
							{term}
						</li>
					))}
				</ul>
			) : (
				<p className="text-sm text-muted-foreground">{empty}</p>
			)}
		</section>
	);
}

function KeywordResults({ description }: { description: string }) {
	const draft = useStore(editorStore, (state) => state.draft);
	const match = useMemo(
		() => (draft ? matchJobKeywords(description, draft) : null),
		[description, draft],
	);
	if (!match) return null;
	return (
		<div className="flex flex-col gap-3 border-t pt-4">
			<p id={resultsId} tabIndex={-1} className="text-sm text-muted-foreground">
				{match.total
					? `${match.matched.length} in your resume · ${match.missing.length} missing`
					: "No keywords found. Try pasting the role’s requirements."}
			</p>
			{match.total > jobKeywordLimit && (
				<p className="text-xs text-muted-foreground">
					Showing the {jobKeywordLimit} most frequent terms from the job description.
				</p>
			)}
			{match.total > 0 && (
				<div className="grid gap-4 sm:grid-cols-2">
					<KeywordList title="In your resume" terms={match.matched} empty="No matches yet." />
					<KeywordList
						title="Missing from your resume"
						terms={match.missing}
						empty="Every term shown appears in your resume."
					/>
				</div>
			)}
		</div>
	);
}

export function JobKeywordsDialog({
	open,
	onCloseAutoFocus,
}: {
	open: boolean;
	onCloseAutoFocus: (event: Event) => void;
}) {
	const [description, setDescription] = useState("");
	const [compared, setCompared] = useState("");
	const [error, setError] = useState<string>();
	const hasDraft = useStore(editorStore, (state) => Boolean(state.draft));
	const title = useRef<HTMLHeadingElement>(null);
	const focus = useEditorFocus();

	function updateDescription(value: string) {
		setDescription(value);
		setError(undefined);
		setCompared("");
	}

	function compare(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = jobDescriptionSchema.safeParse(description);
		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message);
			focus(descriptionId);
			return;
		}
		setCompared(parsed.data);
		focus(resultsId);
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				const { overlay, setOverlay } = uiStore.getState();
				if (!next && overlay?.type === "job-keywords") setOverlay(null);
			}}
		>
			<DialogContent
				className="subtle-scrollbar sm:max-w-lg"
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					title.current?.focus();
				}}
				onCloseAutoFocus={onCloseAutoFocus}
			>
				<DialogHeader className="pr-8">
					<DialogTitle ref={title} tabIndex={-1}>
						Job keywords
					</DialogTitle>
					<DialogDescription>
						Compare a job description with the visible content in your resume. The job description
						stays in this browser tab.
					</DialogDescription>
				</DialogHeader>
				<form onSubmit={compare}>
					<FieldGroup className="gap-3">
						<Field data-invalid={Boolean(error)} className="gap-2">
							<FieldLabel htmlFor={descriptionId}>Job description</FieldLabel>
							<Textarea
								id={descriptionId}
								value={description}
								onChange={(event) => updateDescription(event.target.value)}
								rows={5}
								autoComplete="off"
								spellCheck={false}
								aria-invalid={Boolean(error)}
								aria-describedby={error ? `${descriptionId}-error` : undefined}
								className="field-sizing-fixed max-h-48 resize-y"
							/>
							<FieldError id={`${descriptionId}-error`}>{error}</FieldError>
						</Field>
						<div className="flex flex-wrap gap-2">
							<Button type="submit" className="pointer-coarse:min-h-11" disabled={!hasDraft}>
								Compare keywords
							</Button>
							<Button
								type="button"
								variant="ghost"
								className="pointer-coarse:min-h-11"
								disabled={!description}
								onClick={() => {
									updateDescription("");
									focus(descriptionId);
								}}
							>
								Clear
							</Button>
						</div>
					</FieldGroup>
				</form>
				{compared && <KeywordResults description={compared} />}
			</DialogContent>
		</Dialog>
	);
}
