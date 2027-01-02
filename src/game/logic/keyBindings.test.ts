import { describe, expect, it } from 'vitest';
import {
  assignKey,
  BINDABLE_ACTIONS,
  codeToKey,
  DEFAULT_KEY_BINDINGS,
  keyDisplay,
  missingActions,
  readKeyBindings,
  RESERVED_KEYS,
} from './keyBindings';

describe('DEFAULT_KEY_BINDINGS', () => {
  it('has a non-empty key for every bindable action', () => {
    for (const a of BINDABLE_ACTIONS) expect(DEFAULT_KEY_BINDINGS[a], a).toBeTruthy();
  });

  it('has no two actions sharing the same key', () => {
    const keys = Object.values(DEFAULT_KEY_BINDINGS);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('contains no reserved keys', () => {
    for (const a of BINDABLE_ACTIONS) {
      expect(RESERVED_KEYS.has(DEFAULT_KEY_BINDINGS[a]), `${a} uses reserved key ${DEFAULT_KEY_BINDINGS[a]}`).toBe(false);
    }
  });

  it('defaults pause to P', () => {
    expect(DEFAULT_KEY_BINDINGS.pause).toBe('P');
  });
});

describe('assignKey', () => {
  it('replaces the key for the given action', () => {
    const result = assignKey(DEFAULT_KEY_BINDINGS, 'down', 'J');
    expect(result.down).toBe('J');
  });

  it('displaces the existing owner of the new key (sets it to empty)', () => {
    // 'left' is currently 'LEFT'; if we assign 'LEFT' to 'down', 'left' should become ''
    const result = assignKey(DEFAULT_KEY_BINDINGS, 'down', 'LEFT');
    expect(result.down).toBe('LEFT');
    expect(result.left).toBe('');
  });

  it('does not touch unrelated bindings', () => {
    const result = assignKey(DEFAULT_KEY_BINDINGS, 'down', 'J');
    expect(result.left).toBe(DEFAULT_KEY_BINDINGS.left);
    expect(result.vowel).toBe(DEFAULT_KEY_BINDINGS.vowel);
  });

  it('leaves the original object unchanged', () => {
    const original = { ...DEFAULT_KEY_BINDINGS };
    assignKey(DEFAULT_KEY_BINDINGS, 'down', 'J');
    expect(DEFAULT_KEY_BINDINGS).toEqual(original);
  });
});

describe('missingActions', () => {
  it('returns an empty set for the defaults (all assigned)', () => {
    expect(missingActions(DEFAULT_KEY_BINDINGS).size).toBe(0);
  });

  it('returns the action whose key was displaced', () => {
    const after = assignKey(DEFAULT_KEY_BINDINGS, 'down', 'LEFT'); // 'left' loses its key
    expect(missingActions(after).has('left')).toBe(true);
    expect(missingActions(after).size).toBe(1);
  });
});

describe('codeToKey', () => {
  it('converts letter keys', () => {
    expect(codeToKey('KeyA')).toBe('A');
    expect(codeToKey('KeyZ')).toBe('Z');
  });

  it('converts digit keys to word names', () => {
    expect(codeToKey('Digit0')).toBe('ZERO');
    expect(codeToKey('Digit1')).toBe('ONE');
    expect(codeToKey('Digit9')).toBe('NINE');
  });

  it('converts arrow keys', () => {
    expect(codeToKey('ArrowLeft')).toBe('LEFT');
    expect(codeToKey('ArrowRight')).toBe('RIGHT');
    expect(codeToKey('ArrowUp')).toBe('UP');
    expect(codeToKey('ArrowDown')).toBe('DOWN');
  });

  it('converts Space and Escape', () => {
    expect(codeToKey('Space')).toBe('SPACE');
    expect(codeToKey('Escape')).toBe('ESC');
  });

  it('converts function keys', () => {
    expect(codeToKey('F1')).toBe('F1');
    expect(codeToKey('F12')).toBe('F12');
  });

  it('returns null for modifier keys and unknown codes', () => {
    expect(codeToKey('ShiftLeft')).toBeNull();
    expect(codeToKey('ControlLeft')).toBeNull();
    expect(codeToKey('MetaLeft')).toBeNull();
  });
});

describe('keyDisplay', () => {
  it('converts arrow key names to arrow characters', () => {
    expect(keyDisplay('LEFT')).toBe('←');
    expect(keyDisplay('RIGHT')).toBe('→');
    expect(keyDisplay('UP')).toBe('↑');
    expect(keyDisplay('DOWN')).toBe('↓');
  });

  it('converts digit words to their numeral', () => {
    expect(keyDisplay('ONE')).toBe('1');
    expect(keyDisplay('THREE')).toBe('3');
  });

  it('returns single letters as-is', () => {
    expect(keyDisplay('A')).toBe('A');
    expect(keyDisplay('Q')).toBe('Q');
  });
});

describe('readKeyBindings', () => {
  it('falls back to defaults for null/undefined input', () => {
    expect(readKeyBindings(null)).toEqual(DEFAULT_KEY_BINDINGS);
    expect(readKeyBindings(undefined)).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('applies valid overrides from the raw object', () => {
    const result = readKeyBindings({ ...DEFAULT_KEY_BINDINGS, left: 'A' });
    expect(result.left).toBe('A');
    expect(result.right).toBe(DEFAULT_KEY_BINDINGS.right);
  });

  it('ignores fields whose value is not a non-empty string', () => {
    const result = readKeyBindings({ ...DEFAULT_KEY_BINDINGS, left: '', down: 42 });
    expect(result.left).toBe(DEFAULT_KEY_BINDINGS.left);
    expect(result.down).toBe(DEFAULT_KEY_BINDINGS.down);
  });
});
