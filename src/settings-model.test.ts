import { describe, expect, it } from 'vitest';

import sharedDefaults from './default-settings.json';
import { DEFAULT_SETTINGS, formatModifiers, formatShortcut, shortcutFromKey } from './settings-model';

const NO_MODIFIERS = { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };

describe('DEFAULT_SETTINGS', () => {
  // 同じ見本を、Rust側のテスト (src-tauri/src/settings.rs) も既定の設定と比べる。2つの既定がずれると、どちらかが落ちる
  it('Rust側と共有する見本と一致する', () => {
    expect(DEFAULT_SETTINGS).toEqual(sharedDefaults);
  });
});

describe('shortcutFromKey', () => {
  it('修飾キーとキーを、決まった順に並べる', () => {
    const shortcut = shortcutFromKey({ ...NO_MODIFIERS, code: 'Space', ctrlKey: true, altKey: true });

    expect(shortcut).toBe('Control+Alt+Space');
  });

  it('ControlかOptionを含むCommandとの組み合わせを受ける', () => {
    const shortcut = shortcutFromKey({ ...NO_MODIFIERS, code: 'KeyK', metaKey: true, ctrlKey: true });

    expect(shortcut).toBe('Control+Super+KeyK');
  });

  it('Commandだけの組み合わせは受けない', () => {
    expect(shortcutFromKey({ ...NO_MODIFIERS, code: 'KeyC', metaKey: true })).toBeUndefined();
  });

  it('CommandとShiftだけの組み合わせは受けない', () => {
    expect(shortcutFromKey({ ...NO_MODIFIERS, code: 'KeyK', metaKey: true, shiftKey: true })).toBeUndefined();
  });

  it('修飾キーなしの組み合わせは受けない', () => {
    expect(shortcutFromKey({ ...NO_MODIFIERS, code: 'KeyA' })).toBeUndefined();
  });

  it('Shiftだけの組み合わせは受けない', () => {
    expect(shortcutFromKey({ ...NO_MODIFIERS, code: 'KeyA', shiftKey: true })).toBeUndefined();
  });

  it('修飾キーだけを押した状態は受けない', () => {
    expect(shortcutFromKey({ ...NO_MODIFIERS, code: 'ControlLeft', ctrlKey: true })).toBeUndefined();
  });
});

describe('formatShortcut', () => {
  it('修飾キーを記号にする', () => {
    expect(formatShortcut('Control+Alt+Space')).toBe('⌃⌥Space');
  });

  it('文字と数字のキーは、その文字だけを出す', () => {
    expect(formatShortcut('Shift+Super+KeyK')).toBe('⇧⌘K');
    expect(formatShortcut('Control+Digit1')).toBe('⌃1');
  });

  it('ファンクションキーはそのまま出す', () => {
    expect(formatShortcut('Alt+F5')).toBe('⌥F5');
  });
});

describe('formatModifiers', () => {
  it('押している修飾キーを、決まった順の記号にする', () => {
    expect(formatModifiers({ ...NO_MODIFIERS, metaKey: true, ctrlKey: true })).toBe('⌃⌘');
  });

  it('修飾キーを押していないときは空になる', () => {
    expect(formatModifiers(NO_MODIFIERS)).toBe('');
  });
});
