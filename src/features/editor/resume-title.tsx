import { PencilIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useEditorFocus } from "@/features/editor/editor-controls";
import { displayResumeTitle } from "@/lib/resume-text";
import { resumeTitleLimit, resumeTitleSchema } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import { uiStore, type ResumeTitleEdit } from "@/stores/ui-store";

const editTitleId = "editor-rename";
const titleInputId = "resume-title";

function ResumeTitleForm({
	title,
	busy,
	onFinish,
}: {
	title: string;
	busy: boolean;
	onFinish: () => void;
}) {
	const [value, setValue] = useState(title);
	const [error, setError] = useState<string>();
	const [saving, setSaving] = useState(false);
	const locked = busy || saving;
	const input = useRef<HTMLInputElement>(null);

	useLayoutEffect(() => {
		input.current?.focus();
		input.current?.select();
	}, []);

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (locked) return;
		const parsed = resumeTitleSchema.safeParse(value);
		if (!parsed.success) {
			setError(parsed.error.issues[0]?.message);
			input.current?.focus();
			return;
		}
		setSaving(true);
		try {
			const editor = editorStore.getState();
			editor.rename(parsed.data);
			await editor.flush();
			onFinish();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Could not save the title.");
			setSaving(false);
		}
	}

	return (
		<form
			className="flex min-w-0 flex-col gap-2"
			onSubmit={(event) => void save(event)}
			onKeyDown={(event) => {
				if (event.key === "Escape" && !event.nativeEvent.isComposing && !locked) {
					event.preventDefault();
					onFinish();
				}
			}}
		>
			<Field className="gap-1.5" data-invalid={Boolean(error)}>
				<FieldLabel className="sr-only" htmlFor={titleInputId}>
					Resume title
				</FieldLabel>
				<Input
					ref={input}
					id={titleInputId}
					name="resume-title"
					className="h-12 font-display text-2xl md:text-3xl"
					enterKeyHint="done"
					aria-required="true"
					aria-invalid={Boolean(error)}
					dir="auto"
					aria-describedby={error ? "resume-title-error" : "resume-title-limit"}
					readOnly={locked}
					value={value}
					onChange={(event) => {
						setValue(event.target.value);
						if (error) setError(undefined);
					}}
				/>
				{error ? (
					<FieldError id="resume-title-error">{error}</FieldError>
				) : (
					<FieldDescription id="resume-title-limit">
						Up to {resumeTitleLimit} characters.
					</FieldDescription>
				)}
			</Field>
			<div className="flex flex-wrap justify-end gap-2">
				<Button
					type="button"
					variant="ghost"
					size="sm"
					className="pointer-coarse:min-h-11"
					disabled={locked}
					onClick={onFinish}
				>
					Cancel
				</Button>
				<Button type="submit" size="sm" className="pointer-coarse:min-h-11" disabled={locked}>
					{saving ? "Saving…" : "Save title"}
				</Button>
			</div>
		</form>
	);
}

export function ResumeTitle({ resumeId, busy }: { resumeId?: string; busy: boolean }) {
	const focus = useEditorFocus();
	const title = useStore(editorStore, ({ draft }) => draft?.title ?? "");
	const displayTitle = displayResumeTitle(title);
	const request = useStore(uiStore, ({ resumeTitleEdit }) =>
		resumeId === resumeTitleEdit?.resumeId ? resumeTitleEdit : null,
	);
	function finish(edit: ResumeTitleEdit) {
		const ui = uiStore.getState();
		if (ui.resumeTitleEdit !== edit) return;
		ui.closeResumeTitleEdit(edit);
		focus(edit.triggerId);
	}
	return (
		<div className="flex min-w-0 items-start justify-between gap-3">
			<h2
				id="resume-heading"
				tabIndex={-1}
				dir="auto"
				title={displayTitle}
				className={
					request
						? "sr-only"
						: "line-clamp-2 min-w-0 font-display text-2xl leading-tight wrap-anywhere sm:text-3xl xl:text-4xl"
				}
			>
				{displayTitle}
			</h2>
			{request ? (
				<div className="min-w-0 flex-1">
					<ResumeTitleForm title={title} busy={busy} onFinish={() => finish(request)} />
				</div>
			) : (
				<Button
					id={editTitleId}
					variant="ghost"
					size="icon"
					className="shrink-0 pointer-coarse:size-11"
					disabled={busy || !resumeId}
					aria-label="Rename active resume"
					onClick={() => {
						if (resumeId) uiStore.getState().editResumeTitle({ resumeId, triggerId: editTitleId });
					}}
				>
					<PencilIcon />
				</Button>
			)}
		</div>
	);
}
