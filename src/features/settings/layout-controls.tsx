import { SlidersHorizontalIcon } from "lucide-react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import {
	Popover,
	PopoverContent,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { ResumeAppearance } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

const layoutOptions = {
	template: { label: "Page style", values: { original: "Original", classic: "Classic" } },
	paperSize: { label: "Paper size", values: { a4: "A4", letter: "Letter" } },
	preset: {
		label: "Font",
		values: {
			"modern-sans": "Modern Sans",
			"editorial-serif": "Editorial Serif",
			"classic-clean": "Classic Clean",
		},
	},
	density: {
		label: "Density",
		values: { compact: "Compact", balanced: "Balanced", airy: "Airy" },
	},
	margin: {
		label: "Margins",
		values: { narrow: "Narrow", standard: "Standard", wide: "Wide" },
	},
} as const satisfies {
	[Key in keyof ResumeAppearance]-?: {
		label: string;
		values: Record<
			Key extends "template" ? "original" | "classic" : NonNullable<ResumeAppearance[Key]>,
			string
		>;
	};
};

const layoutKeys = Object.keys(layoutOptions) as (keyof ResumeAppearance)[];
const typefaces: Record<string, string> = {
	"modern-sans": "font-sheet-heading font-semibold",
	"editorial-serif": "font-display font-medium",
	"classic-clean": "font-sans font-medium",
};
const lineSpacing: Record<string, string> = {
	compact: "gap-0.5",
	balanced: "gap-1",
	airy: "gap-1.5",
};
const pageInsets: Record<string, string> = { narrow: "p-0.5", standard: "p-1", wide: "p-1.5" };

function LayoutSample({ setting, value }: { setting: keyof ResumeAppearance; value: string }) {
	return (
		<span aria-hidden="true" className="flex h-7 items-center justify-center">
			{setting === "template" && (
				<span className="flex h-7 w-5 flex-col gap-0.5 rounded-xs border border-current p-0.5">
					<span
						className={cn("mt-px h-0.5 w-2 bg-current", value === "classic" && "self-center")}
					/>
					<span className={cn("h-px w-3 bg-current", value === "classic" && "self-center")} />
					<span className="mt-0.5 h-px bg-current" />
					<span className="h-px w-3 bg-current" />
					<span className="h-px w-2.5 bg-current" />
				</span>
			)}
			{setting === "preset" && (
				<span className={cn("text-2xl leading-none", typefaces[value])}>Aa</span>
			)}
			{setting === "paperSize" && (
				<span
					className={cn(
						"rounded-xs border border-current",
						value === "a4" ? "aspect-210/297 h-7" : "aspect-17/22 h-6.5",
					)}
				/>
			)}
			{setting === "density" && (
				<span className={cn("grid w-7", lineSpacing[value])}>
					<span className="h-px bg-current" />
					<span className="h-px bg-current" />
					<span className="h-px w-4.5 bg-current" />
				</span>
			)}
			{setting === "margin" && (
				<span className={cn("flex h-7 w-6 rounded-xs border border-current", pageInsets[value])}>
					<span className="flex-1 border border-dashed border-current" />
				</span>
			)}
		</span>
	);
}

export function LayoutControls({ disabled }: { disabled: boolean }) {
	const appearance = useStore(editorStore, (state) => state.draft?.appearance);
	const open = useStore(uiStore, (state) => state.overlay?.type === "layout");
	return (
		<Popover
			open={open}
			onOpenChange={(next) => {
				const { overlay, setOverlay } = uiStore.getState();
				if (next || overlay?.type === "layout") setOverlay(next ? { type: "layout" } : null);
			}}
		>
			<PopoverTrigger asChild>
				<Button variant="ghost" size="sm" aria-label="Layout" disabled={disabled || !appearance}>
					<SlidersHorizontalIcon data-icon="inline-start" />
					<span className="sr-only sm:not-sr-only">Layout</span>
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="end"
				aria-labelledby="page-layout-title"
				collisionPadding={12}
				sideOffset={14}
				className="subtle-scrollbar max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-2rem))] gap-4 overflow-y-auto overscroll-contain p-4"
			>
				<PopoverHeader>
					<PopoverTitle id="page-layout-title">Page layout</PopoverTitle>
				</PopoverHeader>
				{appearance && (
					<FieldGroup className="gap-4">
						{layoutKeys.map((key) => {
							const { label, values } = layoutOptions[key];
							return (
								<FieldSet key={key} className="min-w-0 gap-1">
									<FieldLegend variant="label" className="mb-1.5">
										{label}
									</FieldLegend>
									<ToggleGroup
										type="single"
										variant="segment"
										spacing={1}
										aria-label={label}
										value={appearance[key] ?? "original"}
										onValueChange={(value) => {
											if (!Object.hasOwn(values, value)) return;
											const changes =
												key === "template"
													? { template: value === "classic" ? ("classic" as const) : undefined }
													: { [key]: value };
											editorStore.getState().setAppearance(changes);
										}}
										className={cn(
											"grid w-full min-w-0 items-stretch",
											key === "paperSize" || key === "template" ? "grid-cols-2" : "grid-cols-3",
										)}
									>
										{Object.entries(values).map(([value, text]) => (
											<ToggleGroupItem
												key={value}
												value={value}
												className="h-auto min-h-16 min-w-0 flex-col gap-1 px-1 py-2 text-center text-xs leading-tight wrap-anywhere whitespace-normal"
											>
												<LayoutSample setting={key} value={value} />
												<span>{text}</span>
											</ToggleGroupItem>
										))}
									</ToggleGroup>
								</FieldSet>
							);
						})}
					</FieldGroup>
				)}
			</PopoverContent>
		</Popover>
	);
}
