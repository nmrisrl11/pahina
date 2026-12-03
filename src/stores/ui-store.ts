import { createStore } from "zustand/vanilla";
import { settingsRepository } from "@/db/repositories/settings-repository";
import { defaultAppSettings, type AppSettingsRecord } from "@/schemas/settings-schema";

type PreviewZoom = AppSettingsRecord["previewZoom"];
type WorkspaceOverlay =
	| { type: "resume-switcher" | "layout" | "backup" | "ats" | "theme" | "import" }
	| { type: "rename" | "delete"; resumeId: string };

interface UiState {
	mode: "edit" | "preview";
	previewZoom: PreviewZoom;
	overlay: WorkspaceOverlay | null;
	setMode(mode: UiState["mode"]): void;
	setOverlay(overlay: WorkspaceOverlay | null): void;
	loadPreviewZoom(): Promise<void>;
	setPreviewZoom(zoom: PreviewZoom): Promise<void>;
}

export function createUiStore() {
	let zoomVersion = 0;
	return createStore<UiState>()((set) => ({
		mode: "edit",
		previewZoom: defaultAppSettings.previewZoom,
		overlay: null,
		setMode: (mode) => set({ mode }),
		setOverlay: (overlay) => set({ overlay }),
		loadPreviewZoom: async () => {
			const version = zoomVersion;
			const { previewZoom } = await settingsRepository.get();
			if (version === zoomVersion) set({ previewZoom });
		},
		setPreviewZoom: async (previewZoom) => {
			const version = ++zoomVersion;
			set({ previewZoom });
			try {
				await settingsRepository.update({ previewZoom });
			} catch (error) {
				if (version === zoomVersion) {
					const saved = await settingsRepository.get().catch(() => undefined);
					if (saved && version === zoomVersion) set({ previewZoom: saved.previewZoom });
				}
				throw error;
			}
		},
	}));
}

export const uiStore = createUiStore();
