import { describe, expect, it } from 'vitest';
import { changeSetting, changeKeyBindings, currentSettings, settingLabel } from './settings';
import type { SettingsStore } from './settings';
import { fakeStore } from './testkit';
import { DEFAULT_KEY_BINDINGS } from './keyBindings';
import type { Settings } from '../../storage';

describe('settingLabel', () => {
  const full: Settings = { muted: false, reducedMotion: false, swipeEnabled: true, keyBindings: DEFAULT_KEY_BINDINGS };

  it('says what the setting is now, so the button shows the current state', () => {
    expect(settingLabel('muted', full)).toBe('Sound: On');
    expect(settingLabel('muted', { ...full, muted: true })).toBe('Sound: Off');
    expect(settingLabel('reducedMotion', full)).toBe('Motion: Full');
    expect(settingLabel('reducedMotion', { ...full, reducedMotion: true })).toBe('Motion: Reduced');
    expect(settingLabel('swipeEnabled', full)).toBe('Swipe: On');
    expect(settingLabel('swipeEnabled', { ...full, swipeEnabled: false })).toBe('Swipe: Off');
  });
});

describe('currentSettings', () => {
  it('gives what is saved', () => {
    expect(currentSettings(fakeStore({ settings: { muted: true, reducedMotion: false } }))).toMatchObject({ muted: true, reducedMotion: false });
  });
});

describe('changeSetting', () => {
  it('flips one setting and keeps the others', () => {
    const store = fakeStore({ settings: { muted: false, reducedMotion: true } });
    expect(changeSetting(store, 'muted')).toMatchObject({ muted: true, reducedMotion: true });
    expect(changeSetting(store, 'reducedMotion')).toMatchObject({ muted: true, reducedMotion: false });
  });

  it('toggles swipeEnabled', () => {
    const store = fakeStore();
    expect(changeSetting(store, 'swipeEnabled')).toMatchObject({ swipeEnabled: false });
    expect(changeSetting(store, 'swipeEnabled')).toMatchObject({ swipeEnabled: true });
  });

  it('saves the new settings, and keeps the best score and streak in the same record', () => {
    const store = fakeStore({ bestScore: 50, streak: 3 });
    changeSetting(store, 'muted');
    expect(store.data).toMatchObject({ bestScore: 50, streak: 3, settings: { muted: true } });
    expect(store.saves).toHaveLength(1);
  });

  it('flips back on a second change', () => {
    const store: SettingsStore = fakeStore();
    changeSetting(store, 'muted');
    expect(changeSetting(store, 'muted').muted).toBe(false);
  });
});

describe('changeKeyBindings', () => {
  it('saves the provided bindings without touching the other settings', () => {
    const store = fakeStore({ bestScore: 42, settings: { muted: true, reducedMotion: false } });
    const newBindings = { ...DEFAULT_KEY_BINDINGS, left: 'A' };
    changeKeyBindings(store, newBindings);
    expect(store.data.settings.keyBindings.left).toBe('A');
    expect(store.data.settings.muted).toBe(true);
    expect(store.data.bestScore).toBe(42);
  });
});
