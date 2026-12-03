import {
	AlignLeftIcon,
	CheckIcon,
	FileIcon,
	ScanIcon,
	SlidersHorizontalIcon,
	TypeIcon,
} from "lucide-react";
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
	paperSize: { label: "Paper size", Icon: FileIcon, values: { a4: "A4", letter: "Letter" } },
	preset: {
		label: "Font",
		Icon: TypeIcon,
		values: {
			"modern-sans": "Modern Sans",
			"editorial-serif": "Editorial Serif",
			"classic-clean": "Classic Clean",
		},
	},
	density: {
		label: "Density",
		Icon: AlignLeftIcon,
		values: { compact: "Compact", balanced: "Balanced", airy: "Airy" },
	},
	margin: {
		label: "Margins",
		Icon: ScanIcon,
		values: { narrow: "Narrow", standard: "Standard", wide: "Wide" },
	},
} as const satisfies {
	[Key in keyof ResumeAppearance]: {
		label: string;
		Icon: typeof FileIcon;
		values: Record<ResumeAppearance[Key], string>;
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
				className="subtle-scrollbar max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-2rem))] gap-3 overflow-y-auto overscroll-contain p-3"
			>
				<PopoverHeader>
					<PopoverTitle id="page-layout-title">Page layout</PopoverTitle>
				</PopoverHeader>
				{appearance && (
					<FieldGroup className="gap-3">
						{layoutKeys.map((key) => {
							const { label, Icon, values } = layoutOptions[key];
							return (
								<FieldSet key={key} className="min-w-0 gap-1">
									<FieldLegend variant="label" className="mb-1.5">
										<span className="flex items-center gap-1.5">
											<Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
											{label}
										</span>
									</FieldLegend>
									<ToggleGroup
										type="single"
										variant="outline"
										aria-label={label}
										value={appearance[key]}
										onValueChange={(value) => {
											if (Object.hasOwn(values, value))
												editorStore.getState().setAppearance({ [key]: value });
										}}
										className={cn(
											"grid w-full min-w-0 items-stretch",
											key === "paperSize" ? "grid-cols-2" : "grid-cols-3",
										)}
									>
										{Object.entries(values).map(([value, text]) => (
											<ToggleGroupItem
												key={value}
												value={value}
												className="group relative h-auto min-h-15 min-w-0 flex-col gap-1 px-1 py-1.5 text-center text-xs leading-tight whitespace-normal text-muted-foreground active:bg-accent data-[state=on]:border-foreground data-[state=on]:text-foreground"
											>
												<LayoutSample setting={key} value={value} />
												<span>{text}</span>
												<CheckIcon
													aria-hidden="true"
													className="absolute inset-e-1.5 top-1.5 hidden size-3 group-data-[state=on]:block"
												/>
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
