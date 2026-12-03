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
	paperSize: { label: "Paper size", values: { a4: "A4", letter: "Letter" } },
	preset: {
		label: "Font",
		values: {
			"modern-sans": "Modern Sans",
			"editorial-serif": "Editorial Serif",
			"classic-clean": "Classic Clean",
		},
	},
	density: { label: "Density", values: { compact: "Compact", balanced: "Balanced", airy: "Airy" } },
	margin: { label: "Margins", values: { narrow: "Narrow", standard: "Standard", wide: "Wide" } },
} as const satisfies {
	[Key in keyof ResumeAppearance]: { label: string; values: Record<ResumeAppearance[Key], string> };
};

const layoutKeys = Object.keys(layoutOptions) as (keyof ResumeAppearance)[];

export function LayoutControls({ disabled }: { disabled: boolean }) {
	const appearance = useStore(editorStore, (state) => state.draft?.appearance);
	const open = useStore(uiStore, (state) => state.overlay?.type === "layout");
	return (
		<Popover
			open={open}
			onOpenChange={(next) => uiStore.getState().setOverlay(next ? { type: "layout" } : null)}
		>
			<PopoverTrigger asChild>
				<Button variant="ghost" size="sm" disabled={disabled || !appearance}>
					<SlidersHorizontalIcon data-icon="inline-start" />
					Layout
				</Button>
			</PopoverTrigger>
			<PopoverContent
				align="end"
				aria-label="Page layout"
				collisionPadding={12}
				sideOffset={14}
				className="max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-2rem))] gap-4 overflow-y-auto overscroll-contain"
			>
				<PopoverHeader>
					<PopoverTitle>Page layout</PopoverTitle>
				</PopoverHeader>
				{appearance && (
					<FieldGroup className="gap-4">
						{layoutKeys.map((key) => {
							const { label, values } = layoutOptions[key];
							return (
								<FieldSet key={key} className="min-w-0 gap-1">
									<FieldLegend variant="label">{label}</FieldLegend>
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
												className="h-auto min-h-8 min-w-0 px-1.5 py-1.5 text-center leading-tight whitespace-normal"
											>
												{text}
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
