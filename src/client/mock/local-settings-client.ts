import type { SettingsClient } from "@/client/settings-client";
import { DEFAULT_SETTINGS, UserSettingsSchema } from "@/domain/schemas";

export const SETTINGS_KEY = "ik:settings";

/** Settings in localStorage (Phase 1). Missing or invalid data yields the defaults. */
export function createLocalSettingsClient(storage: Storage = globalThis.localStorage): SettingsClient {
  return {
    async get() {
      const raw = storage.getItem(SETTINGS_KEY);
      if (raw === null) return DEFAULT_SETTINGS;
      try {
        const parsed = UserSettingsSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : DEFAULT_SETTINGS;
      } catch {
        return DEFAULT_SETTINGS;
      }
    },
    async save(s) {
      storage.setItem(SETTINGS_KEY, JSON.stringify(s));
    },
  };
}
