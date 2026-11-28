// The two settings and how they read on a button. Saving goes through the store that is passed in
// (src/storage in the game, a fake in tests), so scenes never touch saved data themselves.
import type { Settings, StoredData } from '../../storage';

export type SettingKey = keyof Settings;

export interface SettingsStore {
  load(): StoredData;
  save(data: StoredData): void;
}

/** The saved settings, for screens that show them without a game session. */
export function currentSettings(store: SettingsStore): Settings {
  return store.load().settings;
}

/** The button text: it names the setting and shows how it is now. */
export function settingLabel(key: SettingKey, settings: Settings): string {
  if (key === 'muted') return settings.muted ? 'Sound: Off' : 'Sound: On';
  return settings.reducedMotion ? 'Motion: Reduced' : 'Motion: Full';
}

/** Flips one setting, saves it with the rest of the stored data untouched, and returns the new settings. */
export function changeSetting(store: SettingsStore, key: SettingKey): Settings {
  const data = store.load();
  const settings: Settings = { ...data.settings, [key]: !data.settings[key] };
  store.save({ ...data, settings });
  return settings;
}
