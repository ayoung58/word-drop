import { describe, expect, it } from 'vitest';
import { changeSetting, currentSettings, settingLabel } from './settings';
import type { SettingsStore } from './settings';
import { fakeStore } from './testkit';

describe('settingLabel', () => {
  it('says what the setting is now, so the button shows the current state', () => {
    expect(settingLabel('muted', { muted: false, reducedMotion: false })).toBe('Sound: On');
    expect(settingLabel('muted', { muted: true, reducedMotion: false })).toBe('Sound: Off');
    expect(settingLabel('reducedMotion', { muted: false, reducedMotion: false })).toBe('Motion: Full');
    expect(settingLabel('reducedMotion', { muted: false, reducedMotion: true })).toBe('Motion: Reduced');
  });
});

describe('currentSettings', () => {
  it('gives what is saved', () => {
    expect(currentSettings(fakeStore({ settings: { muted: true, reducedMotion: false } }))).toEqual({ muted: true, reducedMotion: false });
  });
});

describe('changeSetting', () => {
  it('flips one setting and keeps the other', () => {
    const store = fakeStore({ settings: { muted: false, reducedMotion: true } });
    expect(changeSetting(store, 'muted')).toEqual({ muted: true, reducedMotion: true });
    expect(changeSetting(store, 'reducedMotion')).toEqual({ muted: true, reducedMotion: false });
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
