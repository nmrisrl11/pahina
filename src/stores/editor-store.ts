import { shallow } from "zustand/shallow";
import { createStore } from "zustand/vanilla";
import { temporal } from "zundo";
import { createBlankResume } from "@/data/sample-resume";
import { createEarlyCareerResume } from "@/data/resume-starters";
import { resumeRepository, ResumeUnavailableError } from "@/db/repositories/resume-repository";
import { resumeSnapshotRepository } from "@/db/repositories/resume-snapshot-repository";
import { settingsRepository } from "@/db/repositories/settings-repository";
import { addSampleResume, seedInitialResume } from "@/db/seed";
import { readCoverLetters } from "@/lib/cover-letters";
import {
	coreSectionTitles,
	isCoreSectionType,
	resumeTitleSchema,
	type CoreSectionType,
} from "@/schemas/resume-schema";
import type { ResumeSnapshot } from "@/schemas/resume-snapshot-schema";
import type {
	BulletItem,
	CoverLetter,
	CustomEntryItem,
	ResumeAppearance,
	ResumeBasics,
	ResumeContactLink,
	ResumeContent,
	ResumeDocument,
} from "@/schemas/resume-schema";
import {
	editItemList,
	editOptionalSection,
	type ItemEdit,
	type OptionalSectionEdit,
} from "@/stores/resume-edits";

const saveDelayMs = 350;
const typingHistoryWindowMs = 350;

type ResumeMetadata = Omit<ResumeDocument, keyof ResumeContent>;
type ResumeList = "experience" | "skills" | "education" | "projects";
type SaveStatus = "idle" | "saving" | "saved" | "error";

interface EditorState {
	draft: ResumeContent | null;
	metadata: ResumeMetadata | null;
	saveStatus: SaveStatus;
	saveError: Error | null;
	isInitialized: boolean;
	isTransitioning: boolean;
	getActiveResume(): ResumeDocument | null;
	initialize(options?: { restoreActive?: boolean }): Promise<string | undefined>;
	openResume(id: string, signal?: AbortSignal): Promise<ResumeDocument>;
	createResume(title?: string): Promise<ResumeDocument>;
	createEarlyCareerResume(): Promise<ResumeDocument>;
	createSampleResume(): Promise<ResumeDocument>;
	duplicateResume(id: string, title?: string): Promise<ResumeDocument>;
	saveSnapshot(id: string, name: string): Promise<void>;
	renameResume(id: string, title: string): Promise<void>;
	deleteResume(id: string): Promise<void>;
	deleteResumes(ids: readonly string[]): Promise<number>;
	importResumes(
		resumes: readonly ResumeDocument[],
		mode: "merge" | "replace",
		snapshots?: readonly ResumeSnapshot[],
	): Promise<ResumeDocument[]>;
	getWorkspaceBackup(): ReturnType<typeof resumeRepository.readBackup>;
	flush(): Promise<void>;
	undo(): void;
	redo(): void;
	rename(title: string): void;
	updateBasics(changes: Partial<Omit<ResumeBasics, "links">>, typingKey?: string): void;
	setSummary(summary: string): void;
	createCoverLetter(): string;
	updateCoverLetter(id: string, field: "title" | "text", value: string): void;
	removeCoverLetter(id: string): void;
	setAppearance(changes: Partial<ResumeAppearance>): void;
	editLinks(edit: ItemEdit<ResumeContactLink>, typingKey?: string): void;
	editItems<Key extends ResumeList>(
		list: Key,
		edit: ItemEdit<ResumeContent[Key][number]>,
		typingKey?: string,
	): void;
	editRoleBullets(roleId: string, edit: ItemEdit<BulletItem>, typingKey?: string): void;
	editProjectHighlights(projectId: string, edit: ItemEdit<BulletItem>, typingKey?: string): void;
	editCustomEntries(sectionId: string, edit: ItemEdit<CustomEntryItem>, typingKey?: string): void;
	editCustomBullets(
		sectionId: string,
		entryId: string,
		edit: ItemEdit<BulletItem>,
		typingKey?: string,
	): void;
	editOptionalSections(edit: OptionalSectionEdit, typingKey?: string): void;
	moveSection(id: string, beforeId: string | null): void;
	setSectionTitle(sectionId: string, title: string, typingKey: string): void;
	toggleSection(sectionId: string): void;
	showCoreSection(type: CoreSectionType): void;
	restoreStandardHeading(sectionId: string): void;
}

function patch<T extends object>(current: T, changes: Partial<T>): T {
	const next = { ...current, ...changes };
	return shallow(current, next) ? current : next;
}

function editNestedBullets<Item extends { id: string; visible: boolean }, Key extends keyof Item>(
	items: Item[],
	id: string,
	key: Key,
	update: (value: Item[Key]) => Item[Key],
): Item[] {
	const index = items.findIndex((item) => item.id === id);
	if (index === -1) return items;

	const item = items[index];
	const next = update(item[key]);
	if (next === item[key]) return items;

	const result = items.slice();
	result[index] = { ...item, [key]: next };
	return result;
}

export function createEditorStore() {
	let savedDraft: ResumeContent | null = null;
	let savedResume: ResumeDocument | null = null;
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	let inFlight: Promise<void> | undefined;
	let workspaceQueue: Promise<void> = Promise.resolve();
	let lastTypingKey: string | undefined;
	let lastTypedAt = 0;

	const store = createStore<EditorState>()(
		temporal(
			(_set, get) => ({
				draft: null,
				metadata: null,
				saveStatus: "idle",
				saveError: null,
				isInitialized: false,
				isTransitioning: false,
				getActiveResume: () => {
					const { draft, metadata } = get();
					return draft && metadata ? { ...draft, ...metadata } : null;
				},
				initialize: ({ restoreActive = true } = {}) =>
					runWorkspace(async () => {
						if (get().isInitialized) return;

						const sample = await seedInitialResume();
						if (restoreActive) {
							const settings = await settingsRepository.get();
							await selectFallback(settings.lastActiveResumeId, true);
						}
						store.setState({ isInitialized: true });
						return sample?.id;
					}),
				openResume: (id, signal) =>
					runWorkspace(async () => {
						signal?.throwIfAborted();
						const resume = await resumeRepository.getById(id);
						signal?.throwIfAborted();
						if (!resume) throw new ResumeUnavailableError();
						if (savedResume?.id !== id || JSON.stringify(savedResume) !== JSON.stringify(resume)) {
							await activate(resume, signal);
						}
						return resume;
					}),
				createResume: (title) =>
					runWorkspace(() => createAndActivate(createBlankResume(title?.trim() || undefined))),
				createEarlyCareerResume: () =>
					runWorkspace(() => createAndActivate(createEarlyCareerResume())),
				createSampleResume: () =>
					runWorkspace(async () => {
						const sample = await addSampleResume();
						resetDraft(sample);
						return sample;
					}),
				duplicateResume: (id, title) =>
					runWorkspace(async () => {
						const resume = await resumeRepository.duplicate(id, title?.trim() || undefined);
						if (!resume) throw new ResumeUnavailableError();
						await activate(resume);
						return resume;
					}),
				saveSnapshot: (id, name) =>
					runWorkspace(async () => {
						if (savedResume?.id !== id) throw new ResumeUnavailableError();
						await resumeSnapshotRepository.create(name, savedResume);
					}),
				renameResume: (id, title) =>
					runWorkspace(async () => {
						const name = resumeTitleSchema.parse(title);
						const resume = await resumeRepository.getById(id);
						if (!resume) throw new ResumeUnavailableError();
						if (resume.title === name) return;
						const saved = await resumeRepository.save({ ...resume, title: name }, resume);
						if (get().metadata?.id === id) resetDraft(saved);
					}),
				deleteResume: (id) =>
					runWorkspace(async () => {
						await resumeRepository.remove(id);
						if (get().metadata?.id === id) {
							resetDraft(null);
							await selectFallback(null);
						}
					}),
				deleteResumes: (ids) =>
					runWorkspace(async () => {
						const count = await resumeRepository.removeMany(ids);
						const activeId = get().metadata?.id;
						if (activeId && ids.includes(activeId)) resetDraft(null);
						return count;
					}),
				importResumes: (resumes, mode, snapshots) =>
					runWorkspace(async () => {
						const previousId = get().metadata?.id ?? null;
						const imported = await resumeRepository.importMany(resumes, mode, snapshots);
						if (mode === "replace") resetDraft(null);
						if (mode === "replace" || !previousId) {
							await selectFallback(previousId ?? imported[0]?.id ?? null);
						}
						return imported;
					}),
				getWorkspaceBackup: () => runWorkspace(() => resumeRepository.readBackup()),
				flush,
				undo: () => replay("undo"),
				redo: () => replay("redo"),
				rename: (title) => {
					const name = resumeTitleSchema.parse(title);
					changeDraft((draft) => patch(draft, { title: name }));
				},
				updateBasics: (changes, group) =>
					changeDraft(
						(draft) => patch(draft, { basics: patch<ResumeBasics>(draft.basics, changes) }),
						group,
					),
				setSummary: (summary) => changeDraft((draft) => patch(draft, { summary }), "summary"),
				createCoverLetter: () => {
					const id = crypto.randomUUID();
					changeCoverLetters((letters) => {
						const names = new Set(letters.map(({ title }) => title.trim()));
						let number = 1;
						while (names.has(`Letter ${number}`)) number++;
						return [...letters, { id, title: `Letter ${number}`, text: "" }];
					});
					return id;
				},
				updateCoverLetter: (id, field, value) =>
					changeCoverLetters(
						(letters) =>
							letters.map((letter) =>
								letter.id === id && letter[field] !== value
									? { ...letter, [field]: value }
									: letter,
							),
						`cover-letter-${id}-${field}`,
					),
				removeCoverLetter: (id) =>
					changeCoverLetters((letters) => letters.filter((letter) => letter.id !== id)),
				setAppearance: (changes) =>
					changeDraft((draft) => patch(draft, { appearance: patch(draft.appearance, changes) })),
				editLinks: (edit, group) =>
					changeDraft(
						(draft) =>
							patch(draft, {
								basics: patch(draft.basics, { links: editItemList(draft.basics.links, edit) }),
							}),
						group,
					),
				editItems: (list, edit, group) =>
					changeDraft(
						(draft) =>
							patch(draft, {
								[list]: editItemList<ResumeContent[typeof list][number]>(draft[list], edit),
							}),
						group,
					),
				editRoleBullets: (id, edit, group) =>
					changeDraft(
						(draft) =>
							patch(draft, {
								experience: editNestedBullets(draft.experience, id, "bullets", (bullets) =>
									editItemList(bullets, edit),
								),
							}),
						group,
					),
				editProjectHighlights: (id, edit, group) =>
					changeDraft(
						(draft) =>
							patch(draft, {
								projects: editNestedBullets(draft.projects, id, "highlights", (bullets) =>
									editItemList(bullets, edit),
								),
							}),
						group,
					),
				editCustomEntries: (sectionId, edit, group) =>
					changeDraft(
						(draft) => updateCustomEntries(draft, sectionId, (items) => editItemList(items, edit)),
						group,
					),
				editCustomBullets: (sectionId, entryId, edit, group) =>
					changeDraft(
						(draft) =>
							updateCustomEntries(draft, sectionId, (items) =>
								editNestedBullets(items, entryId, "bullets", (bullets) =>
									editItemList(bullets, edit),
								),
							),
						group,
					),
				editOptionalSections: (edit, group) =>
					changeDraft((draft) => editOptionalSection(draft, edit), group),
				moveSection: (id, beforeId) =>
					changeDraft((draft) =>
						patch(draft, {
							sectionOrder: editItemList(draft.sectionOrder, { type: "move", id, beforeId }),
						}),
					),
				setSectionTitle: (id, title, group) =>
					changeDraft(
						(draft) =>
							patch(draft, {
								sectionOrder: editItemList(draft.sectionOrder, {
									type: "update",
									id,
									changes: { title },
								}),
							}),
						group,
					),
				toggleSection: (id) =>
					changeDraft((draft) =>
						patch(draft, {
							sectionOrder: editItemList(draft.sectionOrder, { type: "toggle", id }),
						}),
					),
				showCoreSection: (type) =>
					changeDraft((draft) => {
						if (draft.sectionOrder.some((section) => section.type === type)) return draft;
						return {
							...draft,
							sectionOrder: [
								...draft.sectionOrder,
								{ id: crypto.randomUUID(), type, title: coreSectionTitles[type], visible: true },
							],
						};
					}),
				restoreStandardHeading: (id) =>
					changeDraft((draft) => {
						const section = draft.sectionOrder.find((item) => item.id === id);
						if (!section || !isCoreSectionType(section.type)) return draft;
						return patch(draft, {
							sectionOrder: editItemList(draft.sectionOrder, {
								type: "update",
								id,
								changes: { title: coreSectionTitles[section.type] },
							}),
						});
					}),
			}),
			{
				limit: 50,
				partialize: ({ draft }) => ({ draft }),
				equality: (previous, next) => previous.draft === next.draft,
			},
		),
	);

	function changeCoverLetters(update: (letters: CoverLetter[]) => CoverLetter[], group?: string) {
		changeDraft((draft) => {
			const letters = readCoverLetters(draft);
			const coverLetters = update(letters);
			return shallow(letters, coverLetters)
				? draft
				: { ...draft, coverLetter: undefined, coverLetters };
		}, group);
	}

	function changeDraft(update: (draft: ResumeContent) => ResumeContent, group?: string) {
		const { draft, isTransitioning } = store.getState();
		if (!draft || isTransitioning) return;
		const next = update(draft);
		if (next === draft) return;

		const now = Date.now();
		const history = store.temporal.getState();
		const continuesTyping = Boolean(
			history.isTracking &&
			group &&
			group === lastTypingKey &&
			now - lastTypedAt < typingHistoryWindowMs,
		);
		if (continuesTyping) history.pause();
		try {
			store.setState({ draft: next });
		} finally {
			if (continuesTyping) history.resume();
		}
		lastTypingKey = group;
		lastTypedAt = now;
	}

	function replay(action: "undo" | "redo") {
		if (store.getState().isTransitioning) return;
		lastTypingKey = undefined;
		store.temporal.getState()[action]();
	}

	function clearSaveTimer() {
		if (saveTimer !== undefined) clearTimeout(saveTimer);
		saveTimer = undefined;
	}

	function saveCurrent(): Promise<void> {
		if (inFlight) return inFlight;
		const { draft, metadata } = store.getState();
		if (!draft || !metadata || !savedResume || draft === savedDraft) return Promise.resolve();

		store.setState({ saveStatus: "saving", saveError: null });
		inFlight = resumeRepository
			.save({ ...draft, ...metadata }, savedResume)
			.then((saved) => {
				savedDraft = draft;
				savedResume = saved;
				store.setState({
					metadata: { ...metadata, updatedAt: saved.updatedAt, isSample: saved.isSample },
					saveStatus: store.getState().draft === draft ? "saved" : "saving",
				});
			})
			.catch((cause: unknown) => {
				const error =
					cause instanceof Error ? cause : new Error("Could not save this resume.", { cause });
				store.setState({ saveStatus: "error", saveError: error });
				throw error;
			})
			.finally(() => {
				inFlight = undefined;
			});
		return inFlight;
	}

	async function flush() {
		clearSaveTimer();
		while (inFlight || store.getState().draft !== savedDraft) {
			await saveCurrent();
			clearSaveTimer();
		}
	}

	async function runScheduledSave() {
		try {
			if (inFlight) await inFlight;
			if (saveTimer === undefined) await saveCurrent();
		} catch {
			// The save status retains the error and the draft for retry.
		}
	}

	function runWorkspace<Result>(operation: () => Promise<Result>): Promise<Result> {
		const result = workspaceQueue.then(async () => {
			store.setState({ isTransitioning: true });
			lastTypingKey = undefined;
			try {
				await flush();
				return await operation();
			} finally {
				store.setState({ isTransitioning: false });
			}
		});
		workspaceQueue = result.then(
			() => undefined,
			() => undefined,
		);
		return result;
	}

	function resetDraft(resume: ResumeDocument | null) {
		const history = store.temporal.getState();
		history.pause();
		history.clear();
		lastTypingKey = undefined;
		savedResume = resume;
		try {
			if (resume) {
				const { id, schemaVersion, createdAt, updatedAt, isSample, ...draft } = resume;
				savedDraft = draft;
				store.setState({
					draft,
					metadata: { id, schemaVersion, createdAt, updatedAt, isSample },
					saveStatus: "saved",
					saveError: null,
				});
			} else {
				savedDraft = null;
				store.setState({ draft: null, metadata: null, saveStatus: "idle", saveError: null });
			}
		} finally {
			history.resume();
		}
	}

	async function createAndActivate(content: ResumeContent) {
		const resume = await resumeRepository.create(content);
		await activate(resume);
		return resume;
	}

	async function activate(resume: ResumeDocument | null, signal?: AbortSignal) {
		await settingsRepository.update({ lastActiveResumeId: resume?.id ?? null });
		signal?.throwIfAborted();
		resetDraft(resume);
	}

	async function selectFallback(preferredId: string | null, preferredIsPersisted = false) {
		const preferred = preferredId ? await resumeRepository.getById(preferredId) : undefined;
		const resume = preferred ?? (await resumeRepository.getMostRecent()) ?? null;
		if (preferredIsPersisted && preferredId === (resume?.id ?? null)) {
			resetDraft(resume);
		} else {
			await activate(resume);
		}
	}

	store.subscribe(({ draft }, previous) => {
		if (draft === previous.draft) return;
		clearSaveTimer();
		if (draft === savedDraft && !inFlight) {
			if (store.getState().saveStatus === "saving" || store.getState().saveStatus === "error") {
				store.setState({ saveStatus: draft ? "saved" : "idle", saveError: null });
			}
			return;
		}

		store.setState({ saveStatus: "saving", saveError: null });
		saveTimer = setTimeout(() => {
			saveTimer = undefined;
			void runScheduledSave();
		}, saveDelayMs);
	});

	return store;
}

function updateCustomEntries(
	draft: ResumeContent,
	id: string,
	update: (entries: CustomEntryItem[]) => CustomEntryItem[],
): ResumeContent {
	const section = draft.sectionOrder.find((item) => item.id === id);
	if (!section || isCoreSectionType(section.type) || section.type === "projects") return draft;

	const items = Object.hasOwn(draft.customSections, id) ? draft.customSections[id] : [];
	const next = update(items);
	return items === next
		? draft
		: { ...draft, customSections: { ...draft.customSections, [id]: next } };
}

export const editorStore = createEditorStore();
