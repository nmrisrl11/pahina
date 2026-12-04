import { data, replace, type LoaderFunctionArgs } from "react-router";
import { resumeRepository, ResumeUnavailableError } from "@/db/repositories/resume-repository";
import { settingsRepository } from "@/db/repositories/settings-repository";
import { resumePath } from "@/features/workspace/workspace-navigation";
import { trackPublicEntry } from "@/lib/web-analytics";
import { resumeDocumentSchema } from "@/schemas/resume-schema";
import { editorStore } from "@/stores/editor-store";
import { uiStore } from "@/stores/ui-store";

export class WorkspaceStorageError extends Error {
	constructor(cause: unknown) {
		super("Couldn’t open local storage", { cause });
		this.name = "WorkspaceStorageError";
	}
}

let startup: Promise<void> | undefined;
let firstVisitSampleId: string | undefined;

function startWorkspace() {
	startup ??= settingsRepository
		.open()
		.then(async () => {
			await Promise.all([
				editorStore
					.getState()
					.initialize({ restoreActive: false })
					.then((sampleId) => {
						firstVisitSampleId ??= sampleId;
					}),
				uiStore.getState().loadPreferences(),
			]);
		})
		.catch((cause: unknown) => {
			startup = undefined;
			throw new WorkspaceStorageError(cause);
		});
	return startup;
}

export async function loadWorkspace({ request }: LoaderFunctionArgs) {
	await startWorkspace();
	request.signal.throwIfAborted();
	const sampleId = firstVisitSampleId;
	firstVisitSampleId = undefined;
	if (new URL(request.url).pathname === "/") {
		trackPublicEntry();
		if (sampleId) return replace(resumePath(sampleId));
	}
	return null;
}

export async function loadLibrary({ request }: LoaderFunctionArgs) {
	await startWorkspace();
	request.signal.throwIfAborted();
	try {
		return await resumeRepository.listSummaries();
	} catch (cause) {
		throw new WorkspaceStorageError(cause);
	}
}

export async function loadResume({ params, request }: LoaderFunctionArgs) {
	await startWorkspace();
	const id = resumeDocumentSchema.shape.id.safeParse(params.id);
	if (!id.success) throw data("Resume not found", { status: 404 });

	const editor = editorStore.getState();
	request.signal.throwIfAborted();
	const summaries = resumeRepository.listSummaries().catch(() => []);
	// Restarting the current route can recover an in-memory draft even when storage is failing.
	if (
		editor.metadata?.id === id.data &&
		(editor.saveStatus === "saving" || editor.saveStatus === "error")
	) {
		return { resumes: await summaries };
	}
	try {
		await editor.openResume(id.data, request.signal);
	} catch (error) {
		if (error instanceof ResumeUnavailableError) throw data("Resume not found", { status: 404 });
		throw error;
	}
	return { resumes: await summaries };
}
