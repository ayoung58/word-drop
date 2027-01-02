import Phaser from 'phaser';
import { audio } from '../../audio';
import * as storage from '../../storage';
import type { ModeId } from '../../storage';
import { CAPTURED_KEYS } from '../logic/controls';
import { ACTION_LABELS, assignKey, BINDABLE_ACTIONS, codeToKey, DEFAULT_KEY_BINDINGS, keyDisplay, LEFT_COL_COUNT, missingActions, RESERVED_KEYS } from '../logic/keyBindings';
import type { BindableAction, KeyBindings } from '../logic/keyBindings';
import { changeKeyBindings, changeSetting, currentSettings, settingLabel } from '../logic/settings';
import type { SettingKey } from '../logic/settings';
import { CONTROLS_LAYOUT, GAME_W, hex, PALETTE } from '../../ui/theme';
import { Button } from '../views/Buttons';
import { makeLabel } from '../views/text';

/** Who opened the Controls panel, so the Back button knows where to return. */
export interface ControlsData {
  from: 'Menu' | 'Play';
  mode?: ModeId;
}

/**
 * The Controls panel. Accessible from the main menu (settings icon) and the in-game pause menu.
 * Toggles (Sound, Motion, Swipe) take effect immediately; key bindings need an explicit Save.
 */
export class Controls extends Phaser.Scene {
  private toggleButtons: Partial<Record<SettingKey, Button>> = {};
  /** Key badge button for each bindable action. */
  private badgeButtons = new Map<BindableAction, Button>();
  private saveButton!: Button;
  /** Key bindings currently being edited. Only written to storage on Save. */
  private draft: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
  /** The action whose badge is waiting for a keypress, or null. */
  private listening: BindableAction | null = null;
  private from: 'Menu' | 'Play' = 'Menu';
  private mode?: ModeId;

  constructor() {
    super('Controls');
  }

  create(data: ControlsData): void {
    this.from = data?.from ?? 'Menu';
    this.mode = data?.mode;
    this.listening = null;

    const settings = currentSettings(storage);
    this.draft = { ...settings.keyBindings };

    // ── Title ──────────────────────────────────────────────────────────────
    makeLabel(this, GAME_W / 2, CONTROLS_LAYOUT.titleY, 'CONTROLS', { size: 28 });

    // ── Toggle buttons (Sound, Motion, Swipe) ──────────────────────────────
    const toggleKeys: SettingKey[] = ['muted', 'reducedMotion', 'swipeEnabled'];
    const toggleRects = CONTROLS_LAYOUT.toggles;
    toggleKeys.forEach((key, i) => {
      const rect = toggleRects[i];
      if (!rect) return;
      const btn = new Button(this, { ...rect, labelSize: 11, onPress: () => this.toggle(key) });
      this.toggleButtons[key] = btn;
    });
    this.redrawToggles();

    // ── Key bindings section ───────────────────────────────────────────────
    makeLabel(this, GAME_W / 2, CONTROLS_LAYOUT.sectionLabelY, 'KEY BINDINGS', { size: 11, weight: 600, color: PALETTE.hint });

    const { bindingsStart, rowH, colW, colGap, colX, badgeW, badgeH } = CONTROLS_LAYOUT;

    BINDABLE_ACTIONS.forEach((action, idx) => {
      const col = idx < LEFT_COL_COUNT ? 0 : 1;
      const row = idx < LEFT_COL_COUNT ? idx : idx - LEFT_COL_COUNT;
      const x = colX[col];
      const y = bindingsStart + row * rowH;
      const centerY = y + rowH / 2;

      // Action label — left-aligned inside the column, stopping before the badge.
      const label = makeLabel(this, x + 6, centerY, ACTION_LABELS[action], { size: 10, weight: 600 });
      label.setOrigin(0, 0.5);

      // Key badge — a tappable button on the right side of the column.
      const badgeX = x + colW - badgeW;
      const badgeY = y + (rowH - badgeH) / 2;
      const badge = new Button(this, {
        x: badgeX,
        y: badgeY,
        w: badgeW,
        h: badgeH,
        labelSize: 10,
        onPress: () => this.startListening(action),
      });
      this.badgeButtons.set(action, badge);
    });

    // ── Divider line under bindings (under the taller left column) ────────
    const dividerY = bindingsStart + LEFT_COL_COUNT * rowH + 8;
    const g = this.add.graphics();
    g.lineStyle(1, hex(PALETTE.line), 0.6);
    g.lineBetween(CONTROLS_LAYOUT.colX[0], dividerY, CONTROLS_LAYOUT.colX[0] + colW * 2 + colGap, dividerY);

    // ── Save key bindings ──────────────────────────────────────────────────
    this.saveButton = new Button(this, {
      ...CONTROLS_LAYOUT.save,
      labelSize: 15,
      pressDelay: 60,
      onPress: () => this.saveBindings(),
    });

    // ── Back ───────────────────────────────────────────────────────────────
    new Button(this, {
      ...CONTROLS_LAYOUT.back,
      labelSize: 15,
      pressDelay: 80,
      onPress: () => this.goBack(),
    }).update({ top: 'Back', on: true });

    // ── Keyboard listeners ─────────────────────────────────────────────────
    const kb = this.input.keyboard;
    if (kb) {
      // Prevent arrow keys and space from scrolling the page, same as the game does.
      kb.addCapture(CAPTURED_KEYS);

      kb.on('keydown', (event: KeyboardEvent) => {
        const key = codeToKey(event.code);

        if (this.listening !== null) {
          // Any key while listening: assign it (unless it's reserved or unmappable).
          event.preventDefault();
          if (!key) return; // unknown key (modifier, numpad symbol, etc.) — stay listening
          if (key === 'ESC') {
            // ESC cancels without changing the binding.
            this.listening = null;
            this.redrawBadges();
            return;
          }
          if (RESERVED_KEYS.has(key)) {
            // Reserved for pause — flash the badge briefly to signal rejection.
            this.flashReject(this.listening);
            return;
          }
          this.draft = assignKey(this.draft, this.listening, key);
          this.listening = null;
          this.redrawBadges();
          this.redrawSave();
        } else {
          // Not listening: ESC goes back (same as the Back button).
          if (key === 'ESC') this.goBack();
        }
      });
    }

    this.redrawBadges();
    this.redrawSave();
  }

  // ── Toggles ──────────────────────────────────────────────────────────────

  private toggle(key: SettingKey): void {
    const settings = changeSetting(storage, key);
    // Sound toggle also affects the audio engine.
    if (key === 'muted') audio.setMuted(settings.muted);
    this.redrawToggles();
  }

  private redrawToggles(): void {
    const settings = currentSettings(storage);
    const keys: SettingKey[] = ['muted', 'reducedMotion', 'swipeEnabled'];
    for (const key of keys) {
      this.toggleButtons[key]?.update({ top: settingLabel(key, settings) });
    }
  }

  // ── Key bindings ──────────────────────────────────────────────────────────

  private startListening(action: BindableAction): void {
    this.listening = action;
    this.redrawBadges();
  }

  /** Briefly highlights the badge in the error color to tell the player the key is reserved. */
  private flashReject(action: BindableAction): void {
    const badge = this.badgeButtons.get(action);
    if (!badge) return;
    badge.update({ top: 'RSVD', on: true });
    this.time.delayedCall(600, () => {
      if (this.listening === action) this.redrawBadges(); // still listening for this action
    });
  }

  private redrawBadges(): void {
    const missing = missingActions(this.draft);
    for (const action of BINDABLE_ACTIONS) {
      const badge = this.badgeButtons.get(action);
      if (!badge) continue;
      const isListening = this.listening === action;
      let label: string;
      if (isListening) {
        label = '…';
      } else if (missing.has(action)) {
        label = '???';
      } else {
        label = keyDisplay(this.draft[action]);
      }
      badge.update({ top: label, on: isListening });
    }
  }

  private redrawSave(): void {
    const count = missingActions(this.draft).size;
    this.saveButton.update({
      top: count > 0 ? `Fix ${count} missing key${count === 1 ? '' : 's'}` : 'Save key bindings',
      disabled: count > 0,
    });
  }

  private saveBindings(): void {
    if (missingActions(this.draft).size > 0) return;
    changeKeyBindings(storage, this.draft);
    // Brief visual feedback: the Save button flashes selected after a successful save.
    this.saveButton.update({ top: 'Saved!', on: true, disabled: false });
    this.time.delayedCall(900, () => this.redrawSave());
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  private goBack(): void {
    if (this.from === 'Play') {
      this.scene.start('Play', { mode: this.mode, resume: true });
    } else {
      this.scene.start('Menu');
    }
  }
}
