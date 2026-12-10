import { PlusIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { earlyCareerSections } from "@/data/resume-starters";
import { cn } from "@/lib/utils";
import { coreSectionTitles } from "@/schemas/resume-schema";

const choices = [
	{
		id: "original",
		title: "Original",
		description: "A blank resume with the standard section order.",
	},
	{
		id: "early-career",
		title: "Early Career",
		description:
			"Harvard-inspired. Education first, with Classic styling and sample contact details.",
	},
	{
		id: "sample",
		title: "Try a sample",
		description: "A completed fictional resume you can explore and edit.",
	},
] as const;

type Starter = (typeof choices)[number];
type StarterId = Starter["id"];

function StarterPreview({ kind }: { kind: StarterId }) {
	const classic = kind === "early-career";
	const filled = kind === "sample";
	const headings = classic
		? earlyCareerSections.map(({ title }) => title)
		: Object.values(coreSectionTitles);

	return (
		<span aria-hidden="true" className="grid place-items-center bg-surface-subtle py-3">
			<span className="flex aspect-210/297 w-14 flex-col gap-1 rounded-xs bg-(--sheet-bg) px-1.5 py-2 text-(--sheet-ink) shadow-sm sm:w-24 sm:gap-2 sm:px-3 sm:py-3">
				<span className={cn("flex flex-col gap-0.5 sm:gap-1", classic && "items-center")}>
					<span className="h-0.5 w-5 rounded-full bg-(--sheet-ink) sm:h-1 sm:w-9" />
					<span className="h-px w-7 bg-(--sheet-rule) sm:w-13" />
				</span>
				{headings.map((title) => (
					<span key={title} className="grid gap-0.5">
						<span
							className={cn(
								"border-b pb-px text-[0.28rem] leading-none font-semibold sm:text-[0.43rem]",
								classic ? "border-(--sheet-ink-muted)" : "border-(--sheet-rule)",
							)}
						>
							{title}
						</span>
						{filled && (
							<>
								<span className="h-px w-9/10 bg-(--sheet-rule)" />
								<span className="hidden h-px w-4/5 bg-(--sheet-rule) sm:block" />
							</>
						)}
					</span>
				))}
			</span>
		</span>
	);
}

function StarterChoice({
	choice,
	creating,
	disabled,
	onChoose,
}: {
	choice: Starter;
	creating: StarterId | undefined;
	disabled: boolean;
	onChoose: (id: StarterId) => void;
}) {
	const titleId = useId();
	const descriptionId = useId();

	return (
		<Button
			type="button"
			variant="outline"
			aria-labelledby={titleId}
			aria-describedby={descriptionId}
			aria-disabled={Boolean(creating) || undefined}
			aria-busy={creating === choice.id}
			disabled={disabled && !creating}
			className="grid h-full w-full min-w-0 grid-cols-[5rem_minmax(0,1fr)] items-stretch gap-0 overflow-hidden rounded-lg p-0 text-start sm:grid-cols-1 sm:grid-rows-[10rem_1fr]"
			onClick={() => onChoose(choice.id)}
		>
			<StarterPreview kind={choice.id} />
			<span className="flex min-w-0 flex-col justify-center gap-1 p-3 sm:justify-start sm:gap-2">
				<span id={titleId} className="font-display text-xl leading-none sm:text-2xl">
					{choice.title}
				</span>
				<span
					id={descriptionId}
					className="text-xs leading-relaxed font-normal text-muted-foreground"
				>
					{creating === choice.id ? "Creating resume…" : choice.description}
				</span>
			</span>
		</Button>
	);
}

export function ResumeStarterPicker({
	disabled,
	onCreate,
}: {
	disabled: boolean;
	onCreate: (kind: StarterId) => Promise<void>;
}) {
	const [open, setOpen] = useState(false);
	const [creating, setCreating] = useState<StarterId>();
	const [error, setError] = useState("");
	const pending = useRef(false);

	async function create(kind: StarterId) {
		if (pending.current || disabled) return;
		pending.current = true;
		setCreating(kind);
		setError("");
		try {
			await onCreate(kind);
			setOpen(false);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Could not create the resume. Try again.");
		} finally {
			pending.current = false;
			setCreating(undefined);
		}
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (pending.current) return;
				setOpen(next);
				if (!next) setError("");
			}}
		>
			<DialogTrigger asChild>
				<Button type="button" disabled={disabled} className="min-h-11 rounded-md px-3.5">
					<PlusIcon data-icon="inline-start" /> New resume
				</Button>
			</DialogTrigger>
			<DialogContent showCloseButton={!creating} className="sm:max-w-2xl">
				<DialogHeader className="pe-8">
					<DialogTitle>New resume</DialogTitle>
					<DialogDescription>Choose how you’d like to start.</DialogDescription>
				</DialogHeader>
				<div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
					{choices.map((choice) => (
						<StarterChoice
							key={choice.id}
							choice={choice}
							creating={creating}
							disabled={disabled}
							onChoose={(id) => void create(id)}
						/>
					))}
				</div>
				{error && (
					<p className="text-sm text-danger" role="alert">
						{error}
					</p>
				)}
			</DialogContent>
		</Dialog>
	);
}
