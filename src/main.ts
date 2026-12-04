import './styles.css';

import { invoke } from '@tauri-apps/api/core';

import { DEFAULT_SETTINGS, type Settings } from './settings-model';
import { createTypingView } from './typing-view';

const RESTART_KEYS = { tab: 'Tab', enter: 'Enter', off: undefined };

const view = createTypingView(document.body, DEFAULT_SETTINGS);
let settings = DEFAULT_SETTINGS;

function logError(error: unknown): void {
  console.error(error);
}

function refreshSettings(): void {
  invoke<Settings>('get_settings')
    .then((loaded) => {
      settings = loaded;
      view.applySettings(loaded);
    })
    .catch(logError);
}

window.addEventListener('keydown', (event) => {
  const hasCommandModifier = event.metaKey || event.ctrlKey || event.altKey;
  if (event.metaKey && event.key === ',' && !event.ctrlKey && !event.altKey) {
    event.preventDefault();
    invoke('open_settings').catch(logError);
    return;
  }
  if (event.key === 'Escape' && !hasCommandModifier) {
    event.preventDefault();
    invoke('hide_window').catch(logError);
    return;
  }
  if (event.key === RESTART_KEYS[settings.restartKey] && !hasCommandModifier) {
    event.preventDefault();
    view.restart();
    return;
  }
  if (view.pressKey(event)) event.preventDefault();
});

window.addEventListener('mousedown', () => {
  invoke('start_drag').catch(logError);
});

// Rust側が、ウィンドウを閉じたときに出すイベント。次に開いた時点で、新しい内容が出ている状態にする
window.addEventListener('sukima:hidden', () => {
  if (settings.keepSession) {
    view.resetCounts();
  } else {
    view.restart();
  }
});

// Rust側が、ウィンドウを開いたときに出すイベント
window.addEventListener('sukima:shown', view.appear);

// Rust側が、設定が保存されたときに出すイベント。開いたままでも、変更をその場で反映する
window.addEventListener('sukima:settings', refreshSettings);

// ドラッグした位置のように、画面を経ずに変わる設定もある。開かれるたびに読み直す
window.addEventListener('focus', refreshSettings);

refreshSettings();
