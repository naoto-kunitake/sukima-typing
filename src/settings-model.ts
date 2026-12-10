export const DEFAULT_SHORTCUT = 'Control+Alt+Space';

// 選択肢を持つ項目と、その選択肢。Rust側の同じ名前の型 (src-tauri/src/settings.rs) と同じ並び
export const CHOICES = {
  language: ['en', 'ja'],
  wordList: ['common', 'programming', 'japanese'],
  wordLength: ['short', 'medium', 'long', 'any'],
  capitalMix: ['off', 'few', 'some', 'many'],
  numberMix: ['off', 'few', 'some', 'many'],
  symbolMix: ['off', 'few', 'some', 'many'],
  missBehavior: ['stop', 'advance'],
  restartKey: ['tab', 'enter', 'off'],
  theme: ['dark', 'light', 'system'],
  textSize: ['small', 'medium', 'large'],
  cursorStyle: ['underline', 'box', 'block'],
  doneStyle: ['dim', 'faint', 'hidden'],
  fontWeight: ['light', 'regular', 'bold'],
  letterSpacing: ['normal', 'wide', 'wider'],
  cursorPosition: ['center', 'left'],
  visibleWords: ['all', 'two', 'one'],
  windowSize: ['small', 'medium', 'large', 'custom'],
  display: ['pointer', 'primary'],
  windowPlacement: ['top', 'center', 'bottom'],
  speedUnit: ['wordsPerMinute', 'keysPerMinute'],
  statsPosition: ['top', 'bottom'],
} as const;

export type ChoiceKey = keyof typeof CHOICES;
type Choices = { [Key in ChoiceKey]: (typeof CHOICES)[Key][number] };

export const TOGGLE_KEYS = [
  'keySound',
  'missSound',
  'showKana',
  'showRomaji',
  'skipSpaces',
  'showMiss',
  'shakeOnMiss',
  'smoothMotion',
  'openAnimation',
  'hideOnBlur',
  'keepSession',
  'showKeystrokes',
  'showSpeed',
  'showAccuracy',
  'showTime',
  'showMisses',
  'showWords',
  'showTrayIcon',
  'showDockIcon',
  'launchAtLogin',
] as const;

export const NUMBER_KEYS = ['soundVolume', 'windowWidth', 'windowHeight'] as const;

export type NumberKey = (typeof NUMBER_KEYS)[number];

export type ToggleKey = (typeof TOGGLE_KEYS)[number];

export type Language = Choices['language'];
export type WordListId = Choices['wordList'];
export type WordLength = Choices['wordLength'];

// Rust側の`Settings` (src-tauri/src/settings.rs) と同じ形
export type Settings = Choices &
  Record<ToggleKey, boolean> &
  Record<NumberKey, number> & {
    shortcut: string;
    // 利用者がドラッグで決めた位置。nullのときは`display`と`windowPlacement`から決まる
    windowPosition: { x: number; y: number } | null;
  };

export const DEFAULT_SETTINGS: Settings = {
  shortcut: DEFAULT_SHORTCUT,
  language: 'en',
  wordList: 'common',
  wordLength: 'any',
  capitalMix: 'off',
  numberMix: 'off',
  symbolMix: 'off',
  showKana: false,
  showRomaji: true,
  missBehavior: 'stop',
  restartKey: 'tab',
  skipSpaces: false,
  showMiss: true,
  shakeOnMiss: false,
  keySound: false,
  missSound: false,
  soundVolume: 50,
  theme: 'system',
  textSize: 'medium',
  cursorStyle: 'underline',
  doneStyle: 'dim',
  smoothMotion: false,
  fontWeight: 'regular',
  letterSpacing: 'normal',
  cursorPosition: 'center',
  visibleWords: 'all',
  openAnimation: false,
  windowSize: 'medium',
  windowWidth: 480,
  windowHeight: 180,
  display: 'pointer',
  windowPlacement: 'center',
  windowPosition: null,
  hideOnBlur: true,
  keepSession: false,
  showKeystrokes: false,
  showSpeed: false,
  speedUnit: 'wordsPerMinute',
  showAccuracy: false,
  showTime: false,
  showMisses: false,
  showWords: false,
  statsPosition: 'bottom',
  showTrayIcon: true,
  showDockIcon: false,
  launchAtLogin: false,
};

export function isChoiceKey(value: string | undefined): value is ChoiceKey {
  return value !== undefined && Object.hasOwn(CHOICES, value);
}

export function isNumberKey(value: string | undefined): value is NumberKey {
  return NUMBER_KEYS.some((key) => key === value);
}

export function isToggleKey(value: string | undefined): value is ToggleKey {
  return TOGGLE_KEYS.some((key) => key === value);
}

type Modifiers = {
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
};

type KeyInput = Modifiers & { code: string };

const MODIFIER_SYMBOLS: Record<string, string> = {
  Control: '⌃',
  Alt: '⌥',
  Shift: '⇧',
  Super: '⌘',
};

function modifierNames(input: Modifiers): string[] {
  const names: string[] = [];
  if (input.ctrlKey) names.push('Control');
  if (input.altKey) names.push('Alt');
  if (input.shiftKey) names.push('Shift');
  if (input.metaKey) names.push('Super');
  return names;
}

function keyName(code: string): string | undefined {
  if (code === 'Space') return code;
  if (/^(Key[A-Z]|Digit[0-9]|F([1-9]|1[0-9]))$/.test(code)) return code;
  return undefined;
}

// ControlかOptionを含まない組み合わせは受けない。Shiftだけや修飾キーなしでは、文字を打つたびにウィンドウが開く。
// Commandだけでは、Command+CやCommand+Qなど、ほかのアプリの操作を奪う
export function shortcutFromKey(input: KeyInput): string | undefined {
  const key = keyName(input.code);
  if (key === undefined) return undefined;
  if (!input.ctrlKey && !input.altKey) return undefined;

  return [...modifierNames(input), key].join('+');
}

export function formatModifiers(input: Modifiers): string {
  return formatShortcut(modifierNames(input).join('+'));
}

export function formatShortcut(shortcut: string): string {
  return shortcut
    .split('+')
    .map((part) => MODIFIER_SYMBOLS[part] ?? part.replace(/^(Key|Digit)/, ''))
    .join('');
}
