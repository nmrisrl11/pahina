export class AppFeatureLoadError extends Error {
	constructor(cause: unknown) {
		super("This part of Pahina couldn’t load. Reload the app to try again.", { cause });
		this.name = "AppFeatureLoadError";
	}
}

export async function loadAppFeature<Result>(load: () => Promise<Result>): Promise<Result> {
	try {
		return await load();
	} catch (cause) {
		throw new AppFeatureLoadError(cause);
	}
}
