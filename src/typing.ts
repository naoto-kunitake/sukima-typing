import { guideFrom, type Unit, unitsFromKana } from './romaji';

// 打っている単語の読みの、打った部分と残り
export type Reading = {
  kanaDone: string;
  romajiDone: string;
  units: readonly Unit[];
  typed: string;
};

export type Session = {
  done: string;
  ahead: string;
  missed: boolean;
  recentWords: readonly string[];
  typedCount: number;
  missCount: number;
  wordCount: number;
  // 最初の1打の時刻。まだ打っていないときはundefined
  startedAt: number | undefined;
  // 読みを打つ単語のリストのときだけ持つ。このときaheadの先頭は、1文字ではなく単語が打つ位置になる
  reading: Reading | undefined;
};

export type Rules = {
  words: readonly string[];
  // 単語から読み (かな) への対応。あるときは、単語の文字ではなく、読みをローマ字で打つ
  readings: ReadonlyMap<string, string> | undefined;
  // 混ぜる頻度。0から1。0のときは混ぜない
  capitalRate: number;
  numberRate: number;
  symbolRate: number;
  advancesOnMiss: boolean;
  skipsSpaces: boolean;
};

export type Stats = {
  keystrokes: number;
  // まだ1打もしていないときはundefined
  accuracy: number | undefined;
  // 打ち始めの数秒は、経過時間が短すぎて極端な値になるのでundefined
  wordsPerMinute: number | undefined;
  keysPerMinute: number | undefined;
  misses: number;
  words: number;
  // 最初の1打からの経過時間。まだ打っていないときは0
  elapsedMs: number;
};

type Random = () => number;

// ウィンドウの半分に見える文字数より十分に長くする。短いと、右側が途中で途切れて見える
const AHEAD_MIN_LENGTH = 80;
const DONE_MAX_LENGTH = 80;
const SPEED_MIN_ELAPSED_MS = 3000;
// 速度の単位 (WPM) は、5文字を1語として数える
const CHARS_PER_WORD = 5;
const MS_PER_MINUTE = 60000;

const NUMBER_MAX = 1000;
// Shiftなしで打てて、USとJISのキーボードで同じ位置にある記号だけにする。日本語入力がオンのときも、キーの位置から決められる
const SYMBOLS = [',', '.', ';', '/', '-'];
const SYMBOL_CODES: Record<string, string> = {
  Comma: ',',
  Period: '.',
  Semicolon: ';',
  Slash: '/',
  Minus: '-',
};

export function plainRules(words: readonly string[]): Rules {
  return {
    words,
    readings: undefined,
    capitalRate: 0,
    numberRate: 0,
    symbolRate: 0,
    advancesOnMiss: false,
    skipsSpaces: false,
  };
}

// 最近並べた単語として覚えておく数。リストの半分にする。
// 直前の1語だけだと、2〜3語前に打った単語がまた出る。全部を覚えると、選べる単語が残らない
function recentLimit(words: readonly string[]): number {
  return Math.floor(words.length / 2);
}

function pickWord(words: readonly string[], recent: readonly string[], random: Random): string {
  // 最近並べた単語を除く。除くと1つも残らないとき (1語だけ、全部同じ単語) は、除かずに選ぶ
  const others = words.filter((word) => !recent.includes(word));
  const candidates = others.length > 0 ? others : words;
  const word = candidates[Math.floor(random() * candidates.length)];
  if (word === undefined) {
    throw new Error('words must not be empty');
  }
  return word;
}

// 乱数は、頻度が0より大きい規則のぶんだけ引く。混ぜない規則が、単語の並びを変えないようにする
function decorate(word: string, rules: Rules, random: Random): string {
  // 読みを打つ単語に大文字や記号を足すと、読みと合わなくなる
  if (rules.readings !== undefined) return word;
  let text = word;
  if (rules.capitalRate > 0 && random() < rules.capitalRate) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }
  if (rules.symbolRate > 0 && random() < rules.symbolRate) {
    text += SYMBOLS[Math.floor(random() * SYMBOLS.length)] ?? '';
  }
  return text;
}

function fill(session: Session, rules: Rules, random: Random): Session {
  let { ahead, recentWords } = session;
  const limit = recentLimit(rules.words);
  while (ahead.length < AHEAD_MIN_LENGTH) {
    if (rules.readings === undefined && rules.numberRate > 0 && random() < rules.numberRate) {
      ahead += `${String(Math.floor(random() * NUMBER_MAX))} `;
    }
    const word = pickWord(rules.words, recentWords, random);
    // limitが0のときのslice(-0)は、全部を残す
    recentWords = limit === 0 ? [] : [...recentWords, word].slice(-limit);
    ahead += `${decorate(word, rules, random)} `;
  }
  return { ...session, ahead, recentWords };
}

export function firstWord(ahead: string): string {
  const end = ahead.indexOf(' ');
  return end === -1 ? ahead : ahead.slice(0, end);
}

function readingFor(ahead: string, rules: Rules): Reading | undefined {
  if (rules.readings === undefined) return undefined;
  const word = firstWord(ahead);
  const kana = rules.readings.get(word);
  if (kana === undefined) {
    throw new Error(`no reading for ${word}`);
  }
  return { kanaDone: '', romajiDone: '', units: unitsFromKana(kana), typed: '' };
}

export function createSession(rules: Rules, random: Random = Math.random): Session {
  const empty = {
    done: '',
    ahead: '',
    missed: false,
    recentWords: [],
    typedCount: 0,
    missCount: 0,
    wordCount: 0,
    startedAt: undefined,
    reading: undefined,
  };
  const filled = fill(empty, rules, random);
  return { ...filled, reading: readingFor(filled.ahead, rules) };
}

// 並んだ単語はそのままにして、打数などの数え始めだけを戻す
export function resetCounts(session: Session): Session {
  return { ...session, missed: false, typedCount: 0, missCount: 0, wordCount: 0, startedAt: undefined };
}

function pressReading(
  session: Session,
  reading: Reading,
  key: string,
  rules: Rules,
  random: Random,
  now: number,
): Session {
  // 日本語の単語の間にスペースは打たない。癖で打ったスペースをミスにしない
  if (key === ' ') return session;
  const [unit, ...rest] = reading.units;
  if (unit === undefined) return session;
  // Caps Lockがオンのままでも打てるようにする。綴りは小文字だけで持っている
  const char = key.toLowerCase();
  const startedAt = session.startedAt ?? now;
  const isCorrect = unit.candidates.some((candidate) => candidate.startsWith(reading.typed + char));
  if (!isCorrect && !rules.advancesOnMiss) {
    return { ...session, missed: true, missCount: session.missCount + 1, startedAt };
  }
  const accepted = isCorrect ? char : guideFrom(reading.units, reading.typed).charAt(0);
  const typed = reading.typed + accepted;
  const romajiDone = reading.romajiDone + accepted;
  const counted = {
    ...session,
    missed: !isCorrect,
    typedCount: session.typedCount + (isCorrect ? 1 : 0),
    missCount: session.missCount + (isCorrect ? 0 : 1),
    startedAt,
  };
  if (!unit.candidates.includes(typed)) {
    return { ...counted, reading: { ...reading, romajiDone, typed } };
  }
  if (rest.length > 0) {
    return { ...counted, reading: { kanaDone: reading.kanaDone + unit.kana, romajiDone, units: rest, typed: '' } };
  }
  const word = firstWord(session.ahead);
  const next = fill(
    {
      ...counted,
      done: `${session.done}${word} `.slice(-DONE_MAX_LENGTH),
      ahead: session.ahead.slice(word.length + 1),
      wordCount: session.wordCount + 1,
    },
    rules,
    random,
  );
  return { ...next, reading: readingFor(next.ahead, rules) };
}

export function press(
  session: Session,
  char: string,
  rules: Rules,
  random: Random = Math.random,
  now: number = Date.now(),
): Session {
  if (session.reading !== undefined) return pressReading(session, session.reading, char, rules, random, now);
  // スペースを打たない設定では、癖で打ったスペースをミスにしない
  if (rules.skipsSpaces && char === ' ') return session;
  const startedAt = session.startedAt ?? now;
  const expected = session.ahead.charAt(0);
  const isCorrect = char === expected;
  if (!isCorrect && !rules.advancesOnMiss) {
    return { ...session, missed: true, missCount: session.missCount + 1, startedAt };
  }
  let done = session.done + expected;
  let ahead = session.ahead.slice(1);
  let wordCount = session.wordCount + (expected === ' ' ? 1 : 0);
  if (rules.skipsSpaces && ahead.startsWith(' ')) {
    done += ' ';
    ahead = ahead.slice(1);
    wordCount += 1;
  }
  const next = {
    ...session,
    done: done.slice(-DONE_MAX_LENGTH),
    ahead,
    wordCount,
    missed: !isCorrect,
    typedCount: session.typedCount + (isCorrect ? 1 : 0),
    missCount: session.missCount + (isCorrect ? 0 : 1),
    startedAt,
  };
  return fill(next, rules, random);
}

export function stats(session: Session, now: number): Stats {
  const total = session.typedCount + session.missCount;
  const elapsed = session.startedAt === undefined ? 0 : now - session.startedAt;
  const keysPerMinute = elapsed < SPEED_MIN_ELAPSED_MS ? undefined : session.typedCount / (elapsed / MS_PER_MINUTE);
  return {
    keystrokes: session.typedCount,
    accuracy: total === 0 ? undefined : Math.round((session.typedCount / total) * 100),
    wordsPerMinute: keysPerMinute === undefined ? undefined : Math.round(keysPerMinute / CHARS_PER_WORD),
    keysPerMinute: keysPerMinute === undefined ? undefined : Math.round(keysPerMinute),
    misses: session.missCount,
    words: session.wordCount,
    elapsedMs: elapsed,
  };
}

// これから打つ部分のうち、先頭からwordLimit語ぶんだけを返す。打っている途中の単語も1語に数える
export function visibleAhead(ahead: string, wordLimit: number): string {
  // 単語を打ち終えた直後は、先頭がスペースになる。先頭のスペースを単語の区切りに数えると、何も返らない
  let end = 0;
  for (let count = 0; count < wordLimit; count += 1) {
    end = ahead.indexOf(' ', end + 1);
    if (end === -1) return ahead;
  }
  return ahead.slice(0, end);
}

// 打った部分のうち、末尾からwordLimit語ぶんだけを返す。打っている途中の単語も1語に数える
export function visibleDone(done: string, wordLimit: number): string {
  let start = done.length;
  for (let count = 0; count < wordLimit; count += 1) {
    // 先頭まで来たら探さない。lastIndexOfは負の位置を0として扱うので、先頭のスペースをもう一度見つける
    if (start <= 0) return done;
    start = done.lastIndexOf(' ', start - 1);
    if (start === -1) return done;
  }
  return done.slice(start + 1);
}

// 日本語入力がオンのとき、keyは文字ではなく"Process"になる。そのときは物理キーの位置 (code) から文字を決める
export function charFromKey(key: string, code: string, shiftKey = false): string | undefined {
  if (key.length === 1) return key;
  if (code === 'Space') return ' ';
  if (/^Key[A-Z]$/.test(code)) return shiftKey ? code.slice(3) : code.slice(3).toLowerCase();
  // Shiftを押したときの数字と記号のキーは、キーボードの配列で文字が変わるので決められない
  if (shiftKey) return undefined;
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return SYMBOL_CODES[code];
}
