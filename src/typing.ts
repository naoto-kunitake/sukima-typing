export type Session = {
  done: string;
  ahead: string;
  missed: boolean;
  lastWord: string;
};

type Random = () => number;

// ウィンドウの半分に見える文字数より十分に長くする。短いと、右側が途中で途切れて見える
const AHEAD_MIN_LENGTH = 80;
const DONE_MAX_LENGTH = 80;

function pickWord(words: readonly string[], previous: string, random: Random): string {
  // 直前と同じ単語を除く。除くと1つも残らないとき (1語だけ、全部同じ単語) は、除かずに選ぶ
  const others = words.filter((word) => word !== previous);
  const candidates = others.length > 0 ? others : words;
  const word = candidates[Math.floor(random() * candidates.length)];
  if (word === undefined) {
    throw new Error('words must not be empty');
  }
  return word;
}

function fill(session: Session, words: readonly string[], random: Random): Session {
  let { ahead, lastWord } = session;
  while (ahead.length < AHEAD_MIN_LENGTH) {
    lastWord = pickWord(words, lastWord, random);
    ahead += `${lastWord} `;
  }
  return { ...session, ahead, lastWord };
}

export function createSession(words: readonly string[], random: Random = Math.random): Session {
  return fill({ done: '', ahead: '', missed: false, lastWord: '' }, words, random);
}

export function press(session: Session, char: string, words: readonly string[], random: Random = Math.random): Session {
  if (char !== session.ahead.charAt(0)) {
    return { ...session, missed: true };
  }
  const next = {
    ...session,
    done: (session.done + char).slice(-DONE_MAX_LENGTH),
    ahead: session.ahead.slice(1),
    missed: false,
  };
  return fill(next, words, random);
}

// 日本語入力がオンのとき、keyは文字ではなく"Process"になる。そのときは物理キーの位置 (code) から文字を決める
export function charFromKey(key: string, code: string): string | undefined {
  if (key.length === 1) return key;
  if (code === 'Space') return ' ';
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  return undefined;
}
