import { guideFrom } from './romaji';
import type { Language, Settings } from './settings-model';
import { playKeySound, playMissSound } from './sound';
import {
  charFromKey,
  createSession,
  firstWord,
  press,
  resetCounts,
  type Rules,
  type Stats,
  stats,
  visibleAhead,
  visibleDone,
} from './typing';
import { readingsOf, selectWords } from './words';

type KeyInput = {
  key: string;
  code: string;
  repeat: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
};

export type TypingView = {
  applySettings: (next: Settings) => void;
  // 打つキーとして処理したときにtrueを返す
  pressKey: (input: KeyInput) => boolean;
  // 新しい単語を並べ直す
  restart: () => void;
  // 並んだ単語を残して、打数などの数え始めだけを戻す
  resetCounts: () => void;
  // ウィンドウが開いたときの動きを付ける
  appear: () => void;
};

// 値と単位の間では折り返さない。全部を出して幅が足りないときは、区切りの位置で2行になる
const NBSP = '\u00a0';

// 数が1のときと、それ以外のときの単位。英語は単数形と複数形で語が変わる
type Counted = { one: string; other: string };
type Units = { keystrokes: Counted; misses: Counted; words: Counted; wordsPerMinute: string; keysPerMinute: string };

const UNITS: Record<Language, Units> = {
  en: {
    keystrokes: { one: `${NBSP}key`, other: `${NBSP}keys` },
    misses: { one: `${NBSP}mistake`, other: `${NBSP}mistakes` },
    words: { one: `${NBSP}word`, other: `${NBSP}words` },
    wordsPerMinute: `${NBSP}wpm`,
    keysPerMinute: `${NBSP}keys/min`,
  },
  ja: {
    keystrokes: { one: '打', other: '打' },
    misses: { one: 'ミス', other: 'ミス' },
    words: { one: '語', other: '語' },
    wordsPerMinute: `${NBSP}WPM`,
    keysPerMinute: '打/分',
  },
};

function counted(count: number, unit: Counted): string {
  return `${String(count)}${count === 1 ? unit.one : unit.other}`;
}
const VISIBLE_WORD_LIMITS = { all: undefined, two: 2, one: 1 };
const PERCENT = 100;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SLIDE_DURATION_MS = 90;
const SLIDE_CHAR = '1ch + var(--letter-spacing)';
const SHAKE_DURATION_MS = 160;
const APPEAR_DURATION_MS = 140;
// 時間と速度は、打っていない間も進む。1秒ごとに表示を更新する
const STATS_INTERVAL_MS = 1000;

// 混ぜる量ごとの、単語に混ぜる割合。少しは10語に1語、標準は4語に1語、多めは2語に1語
const MIX_RATES = { off: 0, few: 0.1, some: 0.25, many: 0.5 };

// これが変わったら、単語を並べ直す。スペースを打たない設定は、打つ位置がスペースで止まったままになるのを避けるために含める
const RULE_KEYS = ['wordList', 'wordLength', 'capitalMix', 'numberMix', 'symbolMix', 'skipSpaces'] as const;

function find(root: HTMLElement, selector: string): HTMLElement {
  const element = root.querySelector(selector);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`${selector} is missing in the typing view`);
  }
  return element;
}

function rulesFrom(settings: Settings): Rules {
  return {
    words: selectWords(settings.wordList, settings.wordLength),
    readings: readingsOf(settings.wordList),
    capitalRate: MIX_RATES[settings.capitalMix],
    numberRate: MIX_RATES[settings.numberMix],
    symbolRate: MIX_RATES[settings.symbolMix],
    advancesOnMiss: settings.missBehavior === 'advance',
    skipsSpaces: settings.skipSpaces,
  };
}

function timeText(elapsedMs: number): string {
  const seconds = Math.floor(elapsedMs / MS_PER_SECOND);
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(2, '0');
  return `${String(Math.floor(seconds / SECONDS_PER_MINUTE))}:${rest}`;
}

export function createTypingView(root: HTMLElement, initial: Settings): TypingView {
  const lineElement = find(root, '.line');
  const doneElement = find(root, '.done');
  const cursorElement = find(root, '.cursor');
  const cursorTextElement = find(root, '.cursor-text');
  const kanaElement = find(root, '.kana');
  const kanaDoneElement = find(root, '.kana-done');
  const kanaCursorElement = find(root, '.kana-cursor');
  const kanaAheadElement = find(root, '.kana-ahead');
  const readingElement = find(root, '.reading');
  const romajiElement = find(root, '.romaji');
  const romajiDoneElement = find(root, '.romaji-done');
  const romajiCursorElement = find(root, '.romaji-cursor');
  const romajiAheadElement = find(root, '.romaji-ahead');
  const aheadElement = find(root, '.ahead');
  const statsElement = find(root, '.stats');
  const darkScheme = window.matchMedia('(prefers-color-scheme: dark)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let settings = initial;
  let rules = rulesFrom(settings);
  let session = createSession(rules);

  const speedText = (current: Stats, units: Units): string =>
    settings.speedUnit === 'keysPerMinute'
      ? `${String(current.keysPerMinute ?? 0)}${units.keysPerMinute}`
      : `${String(current.wordsPerMinute ?? 0)}${units.wordsPerMinute}`;

  const statsText = (): string => {
    const current = stats(session, Date.now());
    const units = UNITS[settings.language];
    const parts: string[] = [];
    // 打つ前から値を出す。出さないと、表示をオンにしても、打つまで何も変わらない
    // 速さ、正しさ、量、時間の順。設定画面の行の並び (settings.html) と同じにする
    if (settings.showSpeed) parts.push(speedText(current, units));
    if (settings.showAccuracy) parts.push(`${String(current.accuracy ?? PERCENT)}%`);
    if (settings.showMisses) parts.push(counted(current.misses, units.misses));
    if (settings.showKeystrokes) parts.push(counted(current.keystrokes, units.keystrokes));
    if (settings.showWords) parts.push(counted(current.words, units.words));
    if (settings.showTime) parts.push(timeText(current.elapsedMs));
    return parts.join(' · ');
  };

  const themeName = (): string => {
    if (settings.theme !== 'system') return settings.theme;
    return darkScheme.matches ? 'dark' : 'light';
  };

  const aheadText = (): string => {
    const limit = VISIBLE_WORD_LIMITS[settings.visibleWords];
    return limit === undefined ? session.ahead : visibleAhead(session.ahead, limit);
  };

  const doneText = (): string => {
    const limit = VISIBLE_WORD_LIMITS[settings.visibleWords];
    return limit === undefined ? session.done : visibleDone(session.done, limit);
  };

  const renderStats = (): void => {
    statsElement.textContent = statsText();
  };

  const renderReading = (): void => {
    const { reading } = session;
    kanaElement.hidden = reading === undefined || !settings.showKana;
    romajiElement.hidden = reading === undefined || !settings.showRomaji;
    kanaDoneElement.textContent = reading?.kanaDone ?? '';
    const [unit, ...rest] = reading?.units ?? [];
    kanaCursorElement.textContent = unit?.kana ?? '';
    kanaAheadElement.textContent = rest.map((ahead) => ahead.kana).join('');
    romajiDoneElement.textContent = reading?.romajiDone ?? '';
    const guide = reading === undefined ? '' : guideFrom(reading.units, reading.typed);
    romajiCursorElement.textContent = guide.charAt(0);
    romajiAheadElement.textContent = guide.slice(1);
  };

  // 出している行のうち、押すキーにいちばん近いものに印を付ける。ローマ字、かな、単語の順
  const markedElement = (): HTMLElement => {
    if (session.reading === undefined) return cursorElement;
    if (settings.showRomaji) return romajiCursorElement;
    return settings.showKana ? kanaCursorElement : cursorElement;
  };

  const renderMark = (): void => {
    const marked = markedElement();
    const isMissed = session.missed && settings.showMiss;
    for (const element of [cursorElement, kanaCursorElement, romajiCursorElement]) {
      element.classList.toggle('mark', element === marked);
      element.classList.toggle('missed', element === marked && isMissed);
    }
    const readingRect = readingElement.getBoundingClientRect();
    // 読みを出していないときは寄せない。高さが0でも、打つ位置との間隔のぶんだけ下端が離れている
    const overhang = readingRect.height === 0 ? 0 : readingRect.bottom - cursorElement.getBoundingClientRect().bottom;
    root.style.setProperty('--reading-height', `${String(overhang)}px`);
  };

  const render = (): void => {
    root.dataset.theme = themeName();
    root.dataset.textSize = settings.textSize;
    root.dataset.weight = settings.fontWeight;
    root.dataset.spacing = settings.letterSpacing;
    root.dataset.cursor = settings.cursorStyle;
    root.dataset.cursorPosition = settings.cursorPosition;
    root.dataset.done = settings.doneStyle;
    root.dataset.stats = settings.statsPosition;
    const ahead = aheadText();
    doneElement.textContent = doneText();
    const cursor = session.reading === undefined ? ahead.charAt(0) : firstWord(ahead);
    cursorTextElement.textContent = cursor;
    aheadElement.textContent = ahead.slice(cursor.length);
    renderReading();
    renderMark();
    renderStats();
  };

  const isMoving = (): boolean => !reducedMotion.matches;

  const isSliding = (): boolean => settings.smoothMotion && isMoving();

  // 進んだ幅だけ右にずらした位置から、元の位置へ動かす。文字が左へ流れて見える
  const slide = (distance: string): void => {
    if (!isSliding()) return;
    lineElement.animate([{ transform: `translateX(${distance})` }, { transform: 'translateX(0)' }], {
      duration: SLIDE_DURATION_MS,
      easing: 'ease-out',
    });
  };

  // 読みを打つ単語は、1文字ではなく1語ずつ進む。漢字とかなは幅が1chではないので、打ち終えた単語の幅を測って使う
  const slideDistance = (wordWidth: number | undefined): string =>
    wordWidth === undefined ? `calc(${SLIDE_CHAR})` : `calc(${String(wordWidth)}px + ${SLIDE_CHAR})`;

  const shake = (): void => {
    if (!settings.shakeOnMiss || !isMoving()) return;
    lineElement.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-0.2ch)' },
        { transform: 'translateX(0.2ch)' },
        { transform: 'translateX(0)' },
      ],
      { duration: SHAKE_DURATION_MS },
    );
  };

  const playSound = (isMiss: boolean): void => {
    if (isMiss && settings.missSound) playMissSound(settings.soundVolume);
    if (!isMiss && settings.keySound) playKeySound(settings.soundVolume);
  };

  darkScheme.addEventListener('change', render);
  window.setInterval(renderStats, STATS_INTERVAL_MS);
  render();

  return {
    applySettings(next) {
      const isRulesChanged = RULE_KEYS.some((key) => next[key] !== settings[key]);
      settings = next;
      rules = rulesFrom(next);
      if (isRulesChanged) session = createSession(rules);
      render();
    },
    pressKey(input) {
      if (input.metaKey || input.ctrlKey || input.altKey) return false;
      // 長押しの連続入力を受けると、同じ文字が続く箇所を勝手に通り過ぎ、その先でミスの表示が点滅する
      if (input.repeat) return false;
      const char = charFromKey(input.key, input.code, input.shiftKey);
      if (char === undefined) return false;
      const previous = session;
      // 動かさないときは測らない。測ると、キーを押すたびにレイアウトの計算が走る
      const wordWidth =
        session.reading !== undefined && isSliding() ? cursorElement.getBoundingClientRect().width : undefined;
      session = press(session, char, rules);
      const isMiss = session.missCount > previous.missCount;
      playSound(isMiss);
      render();
      if (isMiss) {
        shake();
      } else if (session.done !== previous.done) {
        slide(slideDistance(wordWidth));
      }
      return true;
    },
    restart() {
      session = createSession(rules);
      render();
    },
    resetCounts() {
      session = resetCounts(session);
      render();
    },
    appear() {
      if (!settings.openAnimation || !isMoving()) return;
      for (const element of [lineElement, statsElement]) {
        element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: APPEAR_DURATION_MS, easing: 'ease-out' });
      }
    },
  };
}
