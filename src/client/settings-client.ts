import type { UserSettings } from "@/domain/types";

export interface SettingsClient {
  /** Returns `DEFAULT_SETTINGS` when nothing valid is stored. */
  get(): Promise<UserSettings>;
  save(s: UserSettings): Promise<void>;
}
