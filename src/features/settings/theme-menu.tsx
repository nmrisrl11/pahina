import { LaptopIcon, MoonIcon, SunIcon } from "lucide-react";
import { useStore } from "zustand";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { uiStore, type WorkspaceTheme } from "@/stores/ui-store";

const themes = {
	light: { label: "Light", icon: SunIcon },
	dark: { label: "Dark", icon: MoonIcon },
	system: { label: "System", icon: LaptopIcon },
};

export function ThemeMenu({
	onError,
	textOnly = false,
}: {
	onError: (error: unknown) => void;
	textOnly?: boolean;
}) {
	const theme = useStore(uiStore, (state) => state.theme);
	const open = useStore(uiStore, (state) => state.overlay?.type === "theme");
	const Icon = themes[theme].icon;

	return (
		<DropdownMenu
			open={open}
			onOpenChange={(next) => uiStore.getState().setOverlay(next ? { type: "theme" } : null)}
		>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size={textOnly ? "sm" : "icon"}
					aria-label={`Theme: ${themes[theme].label}`}
				>
					{textOnly ? "Theme" : <Icon />}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuLabel>Theme</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					value={theme}
					onValueChange={(value) => {
						void uiStore
							.getState()
							.setTheme(value as WorkspaceTheme)
							.catch(onError);
					}}
				>
					{(Object.entries(themes) as [WorkspaceTheme, (typeof themes)[WorkspaceTheme]][]).map(
						([value, { label, icon: ThemeIcon }]) => (
							<DropdownMenuRadioItem key={value} value={value}>
								<ThemeIcon />
								{label}
							</DropdownMenuRadioItem>
						),
					)}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
