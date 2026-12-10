import { EyeIcon, EyeOffIcon } from "lucide-react";
import {
	createContext,
	memo,
	use,
	useCallback,
	useEffect,
	useRef,
	useState,
	type ComponentProps,
	type ReactNode,
} from "react";
import { AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function editorId(...parts: string[]): string {
	return `editor-${encodeURIComponent(JSON.stringify(parts))}`;
}

export const OpenEditorPanels = createContext<readonly string[]>([]);

export function useEditorFocus() {
	const frame = useRef(0);
	useEffect(() => () => cancelAnimationFrame(frame.current), []);
	return useCallback((id: string, firstField = false) => {
		cancelAnimationFrame(frame.current);
		frame.current = requestAnimationFrame(() => {
			const target = document.getElementById(id);
			const field = firstField && target?.querySelector<HTMLElement>("[data-editor-field]");
			const focusable =
				field || target?.querySelector<HTMLElement>("[data-editor-row-trigger]") || target;
			focusable?.focus();
		});
	}, []);
}

type EditorFieldProps = Pick<
	ComponentProps<typeof Input>,
	"id" | "type" | "autoComplete" | "inputMode" | "disabled"
> & {
	label: string;
	value: string;
	update: (value: string) => void;
	multiline?: boolean | "long";
	description?: ReactNode;
	validate?: (value: string) => string | undefined;
	onBlur?: () => void;
};

export const EditorField = memo(function EditorField({
	id,
	label,
	value,
	update,
	multiline,
	description,
	validate,
	onBlur,
	...inputOptions
}: EditorFieldProps) {
	const [touched, setTouched] = useState(false);
	const error = touched ? validate?.(value) : undefined;
	const descriptionId = description ? `${id}-description` : undefined;
	const errorId = error ? `${id}-error` : undefined;
	const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;
	const props = {
		id,
		name: id,
		value,
		onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
			update(event.target.value),
		onBlur:
			validate || onBlur
				? () => {
						if (validate) setTouched(true);
						onBlur?.();
					}
				: undefined,
		"data-editor-field": true,
		"aria-invalid": Boolean(error),
		"aria-describedby": describedBy,
		disabled: inputOptions.disabled,
	};

	return (
		<Field className="min-w-0 gap-1.5" data-invalid={Boolean(error)}>
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			{multiline ? (
				<Textarea className={multiline === "long" ? "max-h-72 min-h-24" : undefined} {...props} />
			) : (
				<Input
					{...inputOptions}
					spellCheck={
						inputOptions.type === "email" || inputOptions.inputMode === "url" ? false : undefined
					}
					{...props}
				/>
			)}
			{description && (
				<FieldDescription id={descriptionId} className="text-xs">
					{description}
				</FieldDescription>
			)}
			{error && <FieldError id={errorId}>{error}</FieldError>}
		</Field>
	);
});

export function VisibilityButton({
	label,
	visible,
	onToggle,
}: {
	label: string;
	visible: boolean;
	onToggle: () => void;
}) {
	const Icon = visible ? EyeIcon : EyeOffIcon;
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			aria-label={`${visible ? "Hide" : "Show"} ${label}`}
			onClick={onToggle}
		>
			<Icon />
		</Button>
	);
}

export function EditorPanel({
	sectionId,
	title,
	children,
	actions,
	confirmation,
}: {
	sectionId: string;
	title: string;
	children: ReactNode;
	actions?: ReactNode;
	confirmation?: ReactNode;
}) {
	const open = use(OpenEditorPanels).includes(sectionId);
	const triggerId = editorId("trigger", sectionId);
	const contentId = editorId("content", sectionId);

	return (
		<AccordionItem
			id={editorId("section", sectionId)}
			value={sectionId}
			className="min-w-0 border-b"
		>
			<div className="flex min-w-0 flex-wrap items-center justify-end gap-x-1 [&>h3]:min-w-[min(100%,6rem)] [&>h3]:flex-1">
				<AccordionTrigger
					id={triggerId}
					aria-controls={contentId}
					className="min-w-0 gap-2 px-1.5 py-3.5"
				>
					<span className="min-w-0 wrap-anywhere">{title}</span>
				</AccordionTrigger>
				{actions}
			</div>
			{confirmation}
			{/* These panels don't animate, so opening one doesn't require a synchronous size measurement. */}
			<div
				id={contentId}
				role="region"
				aria-labelledby={triggerId}
				hidden={!open}
				className="px-1.5 pt-1 pb-5 text-sm [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground"
			>
				{open && children}
			</div>
		</AccordionItem>
	);
}
