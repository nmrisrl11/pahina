import { z } from "zod";

export const appSettingsSchema = z.strictObject({
	id: z.literal("singleton"),
	theme: z.enum(["system", "light", "dark"]),
	lastActiveResumeId: z.uuid().nullable(),
	previewZoom: z.literal(["fit", 75, 100]),
	hasDismissedSampleBanner: z.boolean(),
	hasInitializedWorkspace: z.boolean(),
});

export const settingsPatchSchema = appSettingsSchema.omit({ id: true }).partial();

export type AppSettingsRecord = z.infer<typeof appSettingsSchema>;
export type AppSettingsPatch = z.infer<typeof settingsPatchSchema>;

export const defaultAppSettings: Readonly<AppSettingsRecord> = {
	id: "singleton",
	theme: "system",
	lastActiveResumeId: null,
	previewZoom: "fit",
	hasDismissedSampleBanner: false,
	hasInitializedWorkspace: false,
};
