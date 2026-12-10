import './styles.css';
import './settings.css';

import { invoke } from '@tauri-apps/api/core';

import { getButton, getDialog, getElement, getTypingRoot } from './settings-dom';
import { isMessageKey, type MessageKey, MESSAGES, type Messages } from './settings-messages';
import {
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUT,
  formatShortcut,
  isChoiceKey,
  isNumberKey,
  isToggleKey,
  type Settings,
} from './settings-model';
import { createShortcutRecorder } from './shortcut-recorder';
import { playKeySound } from './sound';
import { createTypingView } from './typing-view';
import { readingsOf } from './words';

// Rust側の`update_settings`が、ホットキーを登録できなかったときに返す値
const SHORTCUT_UNAVAILABLE = 'shortcut-unavailable';

const TAB_IDS = ['general', 'words', 'typing', 'sound', 'appearance', 'stats', 'window', 'about'] as const;
type TabId = (typeof TAB_IDS)[number];

// ドラッグで動かした位置にあることを示す選択肢の値。設定には保存しない
const DRAGGED = 'dragged';

// 選択肢の値は画面の要素から来る文字列で、正しいかどうかはRust側が確かめる
type Change = Partial<Record<keyof Settings, unknown>>;

const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-tab]'));
const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-panel]'));
const radios = Array.from(document.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
const selects = Array.from(document.querySelectorAll<HTMLSelectElement>('select[data-choice]'));
const toggles = Array.from(document.querySelectorAll<HTMLInputElement>('input[data-toggle]'));
const numbers = Array.from(document.querySelectorAll<HTMLInputElement>('input[data-number]'));
const customSizeRow = getElement('custom-size');
const dependents = Array.from(document.querySelectorAll<HTMLElement>('[data-requires]'));
const readingDependents = Array.from(document.querySelectorAll<HTMLElement>('[data-reading]'));
const previewButton = getButton('preview');
const previewRoot = getTypingRoot(previewButton);
const previewNote = getElement('preview-note');
const banner = getElement('banner');
const bannerRoot = getTypingRoot(banner);
const diagram = getElement('diagram');
const diagramWindow = getElement('diagram-window');
const draggedOption = getElement('placement-dragged');
const shortcutButton = getButton('shortcut');
const shortcutResetButton = getButton('shortcut-reset');
const shortcutNote = getElement('shortcut-note');
const restoreButton = getButton('restore');
const restoreDialog = getDialog('restore-dialog');
const restoreConfirmButton = getButton('restore-confirm');
const versionElement = getElement('version');

const preview = createTypingView(previewRoot, DEFAULT_SETTINGS);

let settings: Settings | undefined;
let selectedTab: TabId = 'general';
let errorKey: MessageKey | undefined;

function shortcutText(current: Settings, messages: Messages): string {
  if (!recorder.isRecording()) return formatShortcut(current.shortcut);
  const held = recorder.heldModifiers();
  return held === '' ? messages.shortcutPress : `${held}…`;
}

function renderMessages(language: Settings['language'], messages: Messages): void {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll<HTMLElement>('[data-message]')) {
    const key = element.dataset.message;
    // 同じ文を入れ直さない。読み上げのソフトが、変わっていない文を読み直すことがある
    if (isMessageKey(key) && element.textContent !== messages[key]) element.textContent = messages[key];
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-message-label]')) {
    const key = element.dataset.messageLabel;
    if (isMessageKey(key)) element.setAttribute('aria-label', messages[key]);
  }
}

function frameFor(tab: TabId): 'preview' | 'diagram' | 'banner' {
  if (tab === 'window') return 'diagram';
  if (tab === 'about') return 'banner';
  return 'preview';
}

function renderTabs(): void {
  for (const button of tabButtons) {
    const isSelected = button.dataset.tab === selectedTab;
    button.setAttribute('aria-selected', String(isSelected));
    // 区分の一覧には、Tabキーで1回だけ止まる。区分の間は矢印キーで移る
    button.tabIndex = isSelected ? 0 : -1;
  }
  for (const panel of panels) {
    panel.hidden = panel.dataset.panel !== selectedTab;
  }
  // プレビューに反映されない区分では、同じ枠に別の内容を出す
  const frame = frameFor(selectedTab);
  previewButton.hidden = frame !== 'preview';
  // 保存の失敗は、どの区分を選んでいても、この場所に出す
  previewNote.classList.toggle('invisible', frame !== 'preview' && errorKey !== 'saveFailed');
  diagram.hidden = frame !== 'diagram';
  banner.hidden = frame !== 'banner';
}

// 図の中の四角の大きさを決める、ディスプレイの大きさ。src/settings.cssの割合と同じ前提
const DIAGRAM_SCREEN = { width: 1440, height: 900 };
const PERCENT = 100;

function renderNumber(input: HTMLInputElement, value: number): void {
  input.value = String(value);
  if (input.type !== 'range') return;
  input.title = `${String(value)}%`;
  const min = Number(input.min);
  // style属性はCSPが止める。つまみまでを塗る位置を、CSSの変数として渡す
  input.style.setProperty('--ratio', String((value - min) / (Number(input.max) - min)));
}

function renderDiagram(current: Settings): void {
  diagramWindow.dataset.size = current.windowSize;
  diagramWindow.dataset.placement = current.windowPosition === null ? current.windowPlacement : DRAGGED;
  diagramWindow.style.setProperty(
    '--custom-width',
    `${String((current.windowWidth / DIAGRAM_SCREEN.width) * PERCENT)}%`,
  );
  diagramWindow.style.setProperty(
    '--custom-height',
    `${String((current.windowHeight / DIAGRAM_SCREEN.height) * PERCENT)}%`,
  );
}

function setDisabled(container: HTMLElement, isDisabled: boolean): void {
  container.classList.toggle('disabled', isDisabled);
  for (const input of container.querySelectorAll('input')) {
    input.disabled = isDisabled;
  }
}

// 頼っている項目がどれもオフのときは、変えても何も起きないので、選べなくする
function renderDependents(current: Settings): void {
  for (const container of dependents) {
    const keys = (container.dataset.requires ?? '').split(' ').filter(isToggleKey);
    setDisabled(container, !keys.some((key) => current[key]));
  }
}

// 読みを打つリストだけで働く項目 (on) と、そうでないリストだけで働く項目 (off) を、働かないときは選べなくする
function renderReadingDependents(current: Settings): void {
  const hasReadings = readingsOf(current.wordList) !== undefined;
  for (const container of readingDependents) {
    setDisabled(container, (container.dataset.reading === 'on') !== hasReadings);
  }
}

function renderControls(current: Settings): void {
  const isMoved = current.windowPosition !== null;
  for (const input of radios) {
    if (!isChoiceKey(input.name)) continue;
    const value = input.name === 'windowPlacement' && isMoved ? DRAGGED : current[input.name];
    input.checked = input.value === value;
  }
  for (const select of selects) {
    const key = select.dataset.choice;
    if (isChoiceKey(key)) select.value = current[key];
  }
  for (const input of toggles) {
    const key = input.dataset.toggle;
    if (isToggleKey(key)) input.checked = current[key];
  }
  for (const input of numbers) {
    const key = input.dataset.number;
    if (isNumberKey(key)) renderNumber(input, current[key]);
  }
  // 動かす前から「ドラッグした位置」を出すと、選んでも何も起きない選択肢になる
  draggedOption.hidden = !isMoved;
  customSizeRow.hidden = current.windowSize !== 'custom';
  renderDiagram(current);
  renderDependents(current);
  renderReadingDependents(current);
}

function render(): void {
  if (settings === undefined) return;
  const current = settings;
  const messages = MESSAGES[current.language];
  const isSaveFailed = errorKey === 'saveFailed';
  const errorMessage = errorKey === 'shortcutUnavailable' ? messages.shortcutUnavailable : '';
  // アイコンを隠している間だけ、設定画面への戻り方を出す
  const trayNote = current.showTrayIcon ? '' : messages.trayNote;

  const isRecording = recorder.isRecording();

  renderMessages(current.language, messages);
  renderTabs();
  renderControls(current);
  preview.applySettings(current);
  const previewNoteText = isSaveFailed ? messages.saveFailed : messages.previewNote;
  if (previewNote.textContent !== previewNoteText) previewNote.textContent = previewNoteText;
  previewNote.classList.toggle('error', isSaveFailed);
  // 名前の枠も、選んだ配色と文字の大きさで出す
  bannerRoot.dataset.theme = previewRoot.dataset.theme ?? '';
  bannerRoot.dataset.textSize = previewRoot.dataset.textSize ?? '';

  shortcutButton.textContent = shortcutText(current, messages);
  shortcutButton.classList.toggle('recording', isRecording);
  shortcutResetButton.hidden = isRecording || current.shortcut === DEFAULT_SHORTCUT;
  shortcutNote.textContent = isRecording ? messages.shortcutHint : errorMessage || trayNote;
  shortcutNote.classList.toggle('error', !isRecording && errorMessage !== '');
}

function logError(error: unknown): void {
  console.error(error);
}

function load(): void {
  Promise.all([invoke<Settings>('get_settings'), invoke<boolean>('is_shortcut_registered')])
    .then(([loaded, isRegistered]) => {
      settings = loaded;
      errorKey = isRegistered ? undefined : 'shortcutUnavailable';
      render();
    })
    .catch(logError);
}

function save(change: Change): void {
  if (settings === undefined) return;
  invoke<Settings>('update_settings', { settings: { ...settings, ...change } })
    .then((saved) => {
      settings = saved;
      errorKey = undefined;
      render();
    })
    .catch((error: unknown) => {
      errorKey = error === SHORTCUT_UNAVAILABLE ? 'shortcutUnavailable' : 'saveFailed';
      render();
    });
}

function changeOf(key: keyof Settings, value: unknown): Change {
  const change: Change = {};
  change[key] = value;
  return change;
}

function selectTab(id: TabId | undefined): void {
  if (id === undefined) return;
  selectedTab = id;
  render();
  tabButtons.find((button) => button.dataset.tab === id)?.focus();
}

function resumeShortcut(): void {
  invoke('resume_shortcut').then(load).catch(logError);
}

const recorder = createShortcutRecorder(shortcutButton, {
  onStart: () => {
    // 止めないと、今のホットキーを押したときにタイピングのウィンドウが開き、同じホットキーを選び直せない
    invoke('pause_shortcut').catch(logError);
  },
  onCancel: resumeShortcut,
  onRecord: (shortcut) => {
    if (settings === undefined || shortcut === settings.shortcut) {
      resumeShortcut();
      render();
      return;
    }
    save({ shortcut });
  },
  onChange: render,
});

for (const button of tabButtons) {
  button.addEventListener('click', () => {
    selectTab(TAB_IDS.find((id) => id === button.dataset.tab));
  });
  button.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    selectTab(TAB_IDS[(TAB_IDS.indexOf(selectedTab) + step + TAB_IDS.length) % TAB_IDS.length]);
  });
}

document.addEventListener('change', (event) => {
  const target = event.target;
  if (target instanceof HTMLSelectElement && isChoiceKey(target.dataset.choice)) {
    save(changeOf(target.dataset.choice, target.value));
    return;
  }
  if (!(target instanceof HTMLInputElement)) return;
  if (isNumberKey(target.dataset.number)) {
    // Rust側は整数で持つ。小数を打たれたまま送ると、保存に失敗する
    const value = Math.round(Number(target.value));
    // 選んだ音量を、その場で聞かせる
    if (target.dataset.number === 'soundVolume') playKeySound(value);
    save(changeOf(target.dataset.number, value));
    return;
  }
  if (isToggleKey(target.dataset.toggle)) {
    save(changeOf(target.dataset.toggle, target.checked));
    return;
  }
  if (!isChoiceKey(target.name) || target.value === DRAGGED) return;
  // 位置を選んだら、ドラッグで動かした位置を捨てる。残すと、選んだ位置に動かない
  const reset = target.name === 'windowPlacement' ? { windowPosition: null } : {};
  save({ ...changeOf(target.name, target.value), ...reset });
});

// 保存はつまみを離したときに行う。動かしている間は、塗りと値の表示だけを追従させる
document.addEventListener('input', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.type === 'range') renderNumber(target, Number(target.value));
});

shortcutResetButton.addEventListener('click', () => {
  save({ shortcut: DEFAULT_SHORTCUT });
});

// 押し間違いで、すべての設定が消えないように、戻す前に確認の窓を出す
restoreButton.addEventListener('click', () => {
  restoreDialog.showModal();
  // macOSの確認の窓は、既定のボタンにフォーカスの枠を出さない。同じ見た目にするため、フォーカスは窓そのものに置く
  restoreDialog.focus();
});

// macOSの確認の窓と同じく、Returnで色の付いたボタン (戻す) を動かす。ボタンにフォーカスがあるときは、そのボタンに任せる
restoreDialog.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.target !== restoreDialog) return;
  event.preventDefault();
  restoreConfirmButton.click();
});

getButton('restore-cancel').addEventListener('click', () => {
  restoreDialog.close();
});

restoreConfirmButton.addEventListener('click', () => {
  restoreDialog.close();
  if (settings === undefined) return;
  // 言語まで戻すと、読めない言語の画面になることがある
  save({ ...DEFAULT_SETTINGS, language: settings.language });
});

getButton('reveal-settings').addEventListener('click', () => {
  invoke('reveal_settings_file').catch(logError);
});

getButton('open-repository').addEventListener('click', () => {
  invoke('open_repository').catch(logError);
});

getButton('open-issues').addEventListener('click', () => {
  invoke('open_issues').catch(logError);
});

// WebKitは、クリックしてもボタンにフォーカスを移さない。移さないと、このボタンにキーが届かない
previewButton.addEventListener('click', () => {
  previewButton.focus();
});

previewButton.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    previewButton.blur();
    return;
  }
  if (preview.pressKey(event)) event.preventDefault();
});

previewButton.addEventListener('blur', preview.restart);

// タイピングのウィンドウを動かすと位置が変わる。この画面には通知されないので、前面に来るたびに読み直す
window.addEventListener('focus', load);

// 設定画面を開き直すたびに読む。開いている間にmacOSのアクセントカラーを変えた場合は、次に前面へ来たときに反映する
function loadAccent(): void {
  invoke<string>('accent_color')
    .then((accent) => {
      document.documentElement.dataset.accent = accent;
    })
    .catch(logError);
}

window.addEventListener('focus', loadAccent);
loadAccent();

invoke<string>('app_version')
  .then((version) => {
    versionElement.textContent = version;
  })
  .catch(logError);

load();
