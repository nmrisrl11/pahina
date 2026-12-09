import { createStore } from "zustand/vanilla";
import { settingsRepository } from "@/db/repositories/settings-repository";
import type { AtsPageEstimate } from "@/lib/ats-checker";
import { defaultAppSettings, type AppSettingsRecord } from "@/schemas/settings-schema";

type PreviewZoom = AppSettingsRecord["previewZoom"];
export type WorkspaceTheme = AppSettingsRecord["theme"];
const libraryPageSize = 60;

function initialTheme(): WorkspaceTheme {
	const theme =
		typeof document === "undefined" ? undefined : document.documentElement.dataset.theme;
	return theme === "dark" || theme === "light" ? theme : defaultAppSettings.theme;
}

function mirrorTheme(theme: WorkspaceTheme) {
	if (typeof window === "undefined") return;
	if (import.meta.env.DEV && globalThis.location?.pathname === "/dev/ui-audit.html") return;
	try {
		// Keep this key in sync with the first-paint script in index.html.
		window.localStorage.setItem("pahina:theme:v1", theme);
	} catch {
		// IndexedDB remains the source for saved settings when this mirror is unavailable.
	}
}
export type EditorFocusTarget = {
	resumeId: string;
	panelId: string;
	rowId?: string;
	fieldId?: string;
	selectText?: boolean;
};
export type WorkspaceDialog =
	| { type: "import" }
	| { type: "transfer"; resumeIds?: readonly string[] }
	| { type: "delete" | "rename"; resumeId: string; title: string }
	| {
			type: "delete-many";
			resumeIds: readonly string[];
			resumeNames: readonly string[];
			successFocusId: string;
			onDeleted: () => void;
	  };

type WorkspaceOverlay =
	| {
			type:
				| "resume-switcher"
				| "layout"
				| "backup"
				| "export"
				| "ats"
				| "job-keywords"
				| "theme"
				| "snapshots";
	  }
	| WorkspaceDialog;

export type ResumeTitleEdit = { resumeId: string; triggerId: string };

interface UiState {
	libraryQuery: string;
	librarySort: "edited" | "title";
	libraryRowLimit: number;
	mode: "edit" | "preview";
	previewZoom: PreviewZoom;
	theme: WorkspaceTheme;
	hasDismissedSampleBanner: boolean;
	overlay: WorkspaceOverlay | null;
	pageEstimate: AtsPageEstimate | null;
	editorFocus: EditorFocusTarget | null;
	resumeTitleEdit: ResumeTitleEdit | null;
	setLibraryQuery(query: string): void;
	setLibrarySort(sort: UiState["librarySort"]): void;
	showMoreLibraryRows(): void;
	setMode(mode: UiState["mode"]): void;
	setOverlay(overlay: WorkspaceOverlay | null): void;
	setPageEstimate(estimate: AtsPageEstimate | null): void;
	requestEditorFocus(target: EditorFocusTarget): void;
	clearEditorFocus(target: EditorFocusTarget): void;
	editResumeTitle(request: ResumeTitleEdit): void;
	closeResumeTitleEdit(request: ResumeTitleEdit): void;
	loadPreferences(): Promise<void>;
	setPreviewZoom(zoom: PreviewZoom): Promise<void>;
	setTheme(theme: WorkspaceTheme): Promise<void>;
	dismissSampleBanner(): Promise<void>;
}

export function createUiStore() {
	let zoomVersion = 0;
	let themeVersion = 0;
	return createStore<UiState>()((set) => ({
		libraryQuery: "",
		librarySort: "edited",
		libraryRowLimit: libraryPageSize,
		mode: "edit",
		previewZoom: defaultAppSettings.previewZoom,
		theme: initialTheme(),
		hasDismissedSampleBanner: defaultAppSettings.hasDismissedSampleBanner,
		overlay: null,
		pageEstimate: null,
		editorFocus: null,
		resumeTitleEdit: null,
		setLibraryQuery: (libraryQuery) => set({ libraryQuery }),
		setLibrarySort: (librarySort) => set({ librarySort }),
		showMoreLibraryRows: () =>
			set(({ libraryRowLimit }) => ({ libraryRowLimit: libraryRowLimit + libraryPageSize })),
		setMode: (mode) => set({ mode }),
		setOverlay: (overlay) => set({ overlay }),
		requestEditorFocus: (editorFocus) => set({ editorFocus, mode: "edit", overlay: null }),
		clearEditorFocus: (target) =>
			set((state) => (state.editorFocus === target ? { editorFocus: null } : state)),
		editResumeTitle: (request) =>
			set((state) => ({
				mode: "edit",
				overlay: null,
				resumeTitleEdit:
					state.resumeTitleEdit?.resumeId === request.resumeId ? state.resumeTitleEdit : request,
			})),
		closeResumeTitleEdit: (request) =>
			set((state) => (state.resumeTitleEdit === request ? { resumeTitleEdit: null } : state)),
		setPageEstimate: (pageEstimate) =>
			set((state) => {
				const current = state.pageEstimate;
				return current?.pageCount === pageEstimate?.pageCount &&
					current?.lastPageLineCount === pageEstimate?.lastPageLineCount
					? state
					: { pageEstimate };
			}),
		loadPreferences: async () => {
			const zoom = zoomVersion;
			const theme = themeVersion;
			const settings = await settingsRepository.get();
			if (theme === themeVersion) mirrorTheme(settings.theme);
			set({
				...(zoom === zoomVersion && { previewZoom: settings.previewZoom }),
				...(theme === themeVersion && { theme: settings.theme }),
				hasDismissedSampleBanner: settings.hasDismissedSampleBanner,
			});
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
		setTheme: async (theme) => {
			const version = ++themeVersion;
			await settingsRepository.update({ theme });
			if (version === themeVersion) {
				mirrorTheme(theme);
				set({ theme });
			}
		},
		dismissSampleBanner: async () => {
			await settingsRepository.update({ hasDismissedSampleBanner: true });
			set({ hasDismissedSampleBanner: true });
		},
	}));
}

export const uiStore = createUiStore();
