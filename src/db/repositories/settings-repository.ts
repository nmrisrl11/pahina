import { db } from "@/db/db";
import {
	appSettingsSchema,
	defaultAppSettings,
	settingsPatchSchema,
	type AppSettingsPatch,
	type AppSettingsRecord,
} from "@/schemas/settings-schema";

export const settingsRepository = {
	async open(): Promise<void> {
		if (!db.isOpen()) await db.open();
	},

	async get(): Promise<AppSettingsRecord> {
		const settings = await db.settings.get(defaultAppSettings.id);
		return appSettingsSchema.parse({ ...defaultAppSettings, ...settings });
	},

	async update(patch: AppSettingsPatch): Promise<AppSettingsRecord> {
		const changes = settingsPatchSchema.parse(patch);

		return db.transaction("rw", db.settings, async () => {
			const current = await settingsRepository.get();
			const settings = appSettingsSchema.parse({ ...current, ...changes });
			await db.settings.put(settings);
			return settings;
		});
	},
};
