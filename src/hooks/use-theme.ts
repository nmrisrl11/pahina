import { useEffect } from "react";
import type { WorkspaceTheme } from "@/stores/ui-store";

export function useTheme(theme: WorkspaceTheme) {
	useEffect(() => {
		const media = window.matchMedia("(prefers-color-scheme: dark)");
		const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
		const apply = () => {
			const dark = theme === "dark" || (theme === "system" && media.matches);
			document.documentElement.classList.toggle("dark", dark);
			if (themeColor) themeColor.content = dark ? "#0a0a0a" : "#fafafa";
		};

		apply();
		if (theme === "system") {
			media.addEventListener("change", apply);
			return () => media.removeEventListener("change", apply);
		}
	}, [theme]);
}
