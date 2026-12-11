import { describe, expect, it } from 'vitest';

import {
  charFromKey,
  createSession,
  firstWord,
  plainRules,
  press,
  resetCounts,
  type Rules,
  stats,
  visibleAhead,
  visibleDone,
} from './typing';

const WORDS = ['alpha', 'beta', 'gamma'];

// 0, 0.5, 0.99 を繰り返す。テストのたびに同じ単語の並びになる
function sequence(): () => number {
  const values = [0, 0.5, 0.99];
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0;
    index += 1;
    return value;
  };
}

function typeAll(text: string, words: readonly string[]) {
  const random = sequence();
  let session = createSession(plainRules(words), random);
  for (const char of text) {
    session = press(session, char, plainRules(words), random);
  }
  return session;
}

describe('createSession', () => {
  it('リストの単語を、スペースで区切って並べる', () => {
    const session = createSession(plainRules(WORDS), sequence());

    const words = session.ahead.trimEnd().split(' ');
    expect(words.every((word) => WORDS.includes(word))).toBe(true);
  });

  it('最後の単語の後にもスペースを置く', () => {
    const session = createSession(plainRules(WORDS), sequence());

    expect(session.ahead.endsWith(' ')).toBe(true);
  });

  it('何も打っていない状態で始まる', () => {
    const session = createSession(plainRules(WORDS), sequence());

    expect(session.done).toBe('');
    expect(session.missed).toBe(false);
  });

  it('同じ単語を続けて並べない', () => {
    // 乱数が常に同じ値でも続かないことを見る。直前の単語を除く処理がなければ、同じ単語が並び続ける
    const alwaysFirst = () => 0;
    const words = createSession(plainRules(WORDS), alwaysFirst).ahead.trim().split(' ');

    const repeated = words.filter((word, index) => word === words[index - 1]);
    expect(repeated).toEqual([]);
  });

  it('打ったばかりの単語を、少し後にも並べない', () => {
    // 6語のリストでは、直前の3語と重ならない。乱数が常に同じ値でも、同じ単語が1語おきに出ないことを見る
    const alwaysFirst = () => 0;
    const list = ['one', 'two', 'three', 'four', 'five', 'six'];
    const words = createSession(plainRules(list), alwaysFirst).ahead.trim().split(' ');

    const repeated = words.filter((word, index) => words.slice(Math.max(0, index - 3), index).includes(word));
    expect(repeated).toEqual([]);
  });

  it('打ち進めて足された単語も、打ったばかりの単語と重ならない', () => {
    const list = ['one', 'two', 'three', 'four', 'five', 'six'];
    const rules = plainRules(list);
    const alwaysFirst = () => 0;
    let session = createSession(rules, alwaysFirst);
    let typed = '';
    for (let count = 0; count < 200; count += 1) {
      typed += session.ahead.charAt(0);
      session = press(session, session.ahead.charAt(0), rules, alwaysFirst);
    }
    const words = `${typed}${session.ahead}`.trim().split(' ');

    const repeated = words.filter((word, index) => words.slice(Math.max(0, index - 3), index).includes(word));
    expect(repeated).toEqual([]);
  });

  it('単語が1つだけでも並べられる', () => {
    const session = createSession(plainRules(['solo']), sequence());

    expect(session.ahead.startsWith('solo solo ')).toBe(true);
  });

  it('全部同じ単語でも並べられる', () => {
    const session = createSession(plainRules(['same', 'same']), sequence());

    expect(session.ahead.startsWith('same same ')).toBe(true);
  });

  it('単語が1つもないときは例外を投げる', () => {
    expect(() => createSession(plainRules([]), sequence())).toThrow();
  });
});

describe('press', () => {
  it('正しいキーで打つ位置が1文字進む', () => {
    const session = typeAll('a', WORDS);

    expect(session.done).toBe('a');
    expect(session.ahead.startsWith('lpha ')).toBe(true);
  });

  it('違うキーでは進まず、ミスになる', () => {
    const session = typeAll('x', WORDS);

    expect(session.done).toBe('');
    expect(session.ahead.startsWith('alpha ')).toBe(true);
    expect(session.missed).toBe(true);
  });

  it('ミスの後に正しいキーを打つと、ミスが消える', () => {
    const session = typeAll('xa', WORDS);

    expect(session.done).toBe('a');
    expect(session.missed).toBe(false);
  });

  it('単語の後のスペースも打って進む', () => {
    const session = typeAll('alpha ', WORDS);

    expect(session.done).toBe('alpha ');
  });

  it('打ち続けても、これから打つ部分が尽きない', () => {
    const random = sequence();
    let session = createSession(plainRules(WORDS), random);
    let shortest = session.ahead.length;
    for (let count = 0; count < 1000; count += 1) {
      session = press(session, session.ahead.charAt(0), plainRules(WORDS), random);
      shortest = Math.min(shortest, session.ahead.length);
    }

    expect(shortest).toBeGreaterThan(0);
  });

  it('打ち続けても、打った部分が伸び続けない', () => {
    const random = sequence();
    let session = createSession(plainRules(WORDS), random);
    const lengths: number[] = [];
    for (let count = 1; count <= 1000; count += 1) {
      session = press(session, session.ahead.charAt(0), plainRules(WORDS), random);
      if (count === 500 || count === 1000) lengths.push(session.done.length);
    }

    expect(lengths[0]).toBe(lengths[1]);
  });

  it('渡した状態を書き換えない', () => {
    const before = createSession(plainRules(WORDS), sequence());
    const snapshot = { ...before };

    press(before, 'a', plainRules(WORDS), sequence());

    expect(before).toEqual(snapshot);
  });
});

describe('ミスしても進む設定のpress', () => {
  const rules: Rules = { ...plainRules(WORDS), advancesOnMiss: true };

  it('違うキーでも打つ位置が進み、ミスになる', () => {
    const session = press(createSession(rules, sequence()), 'x', rules, sequence());

    expect(session.done).toBe('a');
    expect(session.missed).toBe(true);
  });

  it('違うキーは、正しく打った数に数えない', () => {
    const session = press(createSession(rules, sequence()), 'x', rules, sequence(), 0);

    expect(stats(session, 0).keystrokes).toBe(0);
    expect(stats(session, 0).accuracy).toBe(0);
  });
});

describe('大文字・数字・記号を混ぜる設定', () => {
  // 0を返す乱数では、どの規則も必ず当たる
  const always = () => 0;

  it('大文字を混ぜると、単語の先頭が大文字になる', () => {
    const session = createSession({ ...plainRules(['alpha', 'beta']), capitalRate: 1 }, always);

    expect(session.ahead.startsWith('Alpha Beta ')).toBe(true);
  });

  it('記号を混ぜると、単語の後に記号が付く', () => {
    const session = createSession({ ...plainRules(['alpha', 'beta']), symbolRate: 1 }, always);

    expect(session.ahead.startsWith('alpha, beta, ')).toBe(true);
  });

  it('数字を混ぜると、単語の間に数が入る', () => {
    const session = createSession({ ...plainRules(['alpha', 'beta']), numberRate: 1 }, always);

    expect(session.ahead.startsWith('0 alpha 0 beta ')).toBe(true);
  });

  it('どれも混ぜないときは、小文字の単語とスペースだけになる', () => {
    const session = createSession(plainRules(WORDS), sequence());

    expect(session.ahead).toMatch(/^[a-z ]+$/);
  });
});

describe('スペースを打たない設定のpress', () => {
  const rules: Rules = { ...plainRules(WORDS), skipsSpaces: true };

  it('単語の最後の文字を打つと、スペースを越えて次の単語へ進む', () => {
    const random = sequence();
    let session = createSession(rules, random);
    for (const char of 'alpha') {
      session = press(session, char, rules, random);
    }

    expect(session.done).toBe('alpha ');
  });

  it('スペースを打っても、ミスにならない', () => {
    const session = press(createSession(rules, sequence()), ' ', rules, sequence(), 0);

    expect(session.missed).toBe(false);
    expect(stats(session, 0).misses).toBe(0);
  });
});

describe('visibleAhead', () => {
  it('打っている途中の単語を含めて、指定した語数までを返す', () => {
    expect(visibleAhead('pha beta gamma delta ', 2)).toBe('pha beta');
  });

  it('1語なら、打っている途中の単語だけを返す', () => {
    expect(visibleAhead('pha beta gamma ', 1)).toBe('pha');
  });

  it('単語を打ち終えた直後 (先頭がスペース) でも、次の単語を返す', () => {
    expect(visibleAhead(' beta gamma ', 1)).toBe(' beta');
  });

  it('語数が足りないときは、全部を返す', () => {
    expect(visibleAhead('pha beta ', 5)).toBe('pha beta ');
  });
});

describe('visibleDone', () => {
  it('打っている途中の単語を含めて、指定した語数までを返す', () => {
    expect(visibleDone('alpha beta gamma del', 2)).toBe('gamma del');
  });

  it('1語なら、打っている途中の単語だけを返す', () => {
    expect(visibleDone('alpha beta ga', 1)).toBe('ga');
  });

  it('単語を打ち終えてスペースを打つ前は、打ち終えた単語を返す', () => {
    expect(visibleDone('alpha beta', 1)).toBe('beta');
  });

  it('次の単語をまだ打っていないとき、1語なら何も返さない', () => {
    expect(visibleDone('alpha beta ', 1)).toBe('');
  });

  it('語数が足りないときは、全部を返す', () => {
    expect(visibleDone(' beta ga', 5)).toBe(' beta ga');
  });
});

describe('resetCounts', () => {
  it('並んだ単語を残して、打数を0に戻す', () => {
    const session = typeAll('alx', WORDS);

    const reset = resetCounts(session);

    expect(reset.done).toBe('al');
    expect(reset.ahead).toBe(session.ahead);
    expect(stats(reset, 0).keystrokes).toBe(0);
    expect(reset.missed).toBe(false);
  });
});

describe('stats', () => {
  it('正しく打った数を数える', () => {
    const session = typeAll('alx', WORDS);

    expect(stats(session, 0).keystrokes).toBe(2);
  });

  it('正しく打った割合を百分率で出す', () => {
    const session = typeAll('alxx', WORDS);

    expect(stats(session, 0).accuracy).toBe(50);
  });

  it('まだ打っていないときは、正確さを出さない', () => {
    const session = createSession(plainRules(WORDS), sequence());

    expect(stats(session, 0).accuracy).toBeUndefined();
  });

  it('5文字を1語として、1分あたりの語数を出す', () => {
    const random = sequence();
    let session = createSession(plainRules(WORDS), random);
    for (const char of 'alpha gamma') {
      session = press(session, char, plainRules(WORDS), random, 1000);
    }

    // 11打 / 5 = 2.2語を、最初の1打から6秒 (0.1分) で打った
    expect(stats(session, 7000).wordsPerMinute).toBe(22);
  });

  it('1分あたりの打数を出す', () => {
    const random = sequence();
    let session = createSession(plainRules(WORDS), random);
    for (const char of 'alpha gamma') {
      session = press(session, char, plainRules(WORDS), random, 1000);
    }

    // 11打を、最初の1打から6秒 (0.1分) で打った
    expect(stats(session, 7000).keysPerMinute).toBe(110);
  });

  it('打ち始めの数秒は、速度を出さない', () => {
    const random = sequence();
    const session = press(createSession(plainRules(WORDS), random), 'a', plainRules(WORDS), random, 1000);

    const current = stats(session, 2000);

    expect([current.wordsPerMinute, current.keysPerMinute]).toEqual([undefined, undefined]);
  });
});

describe('statsの数', () => {
  it('ミスの数を数える', () => {
    const session = typeAll('alxx', WORDS);

    expect(stats(session, 0).misses).toBe(2);
  });

  it('打ち終えた単語の数を数える', () => {
    const session = typeAll('alpha be', WORDS);

    expect(stats(session, 0).words).toBe(1);
  });

  it('最初の1打からの経過時間を出す', () => {
    const random = sequence();
    const session = press(createSession(plainRules(WORDS), random), 'a', plainRules(WORDS), random, 1000);

    expect(stats(session, 4500).elapsedMs).toBe(3500);
  });
});

describe('charFromKey', () => {
  it('文字のキーはその文字を返す', () => {
    expect(charFromKey('a', 'KeyA')).toBe('a');
  });

  it('スペースキーはスペースを返す', () => {
    expect(charFromKey(' ', 'Space')).toBe(' ');
  });

  it('日本語入力がオンのときは、物理キーの位置から文字を決める', () => {
    expect(charFromKey('Process', 'KeyK')).toBe('k');
  });

  it('日本語入力がオンのときのスペースキーも、スペースを返す', () => {
    expect(charFromKey('Process', 'Space')).toBe(' ');
  });

  it('文字ではないキーは何も返さない', () => {
    expect(charFromKey('Enter', 'Enter')).toBeUndefined();
    expect(charFromKey('ArrowLeft', 'ArrowLeft')).toBeUndefined();
  });

  it('日本語入力がオンのときにShiftを押していれば、大文字を返す', () => {
    expect(charFromKey('Process', 'KeyK', true)).toBe('K');
  });

  it('日本語入力がオンのときの数字と記号のキーは、キーの位置から決める', () => {
    expect(charFromKey('Process', 'Digit7')).toBe('7');
    expect(charFromKey('Process', 'Comma')).toBe(',');
  });

  it('日本語入力がオンのときにShiftを押した数字のキーは、何も返さない', () => {
    expect(charFromKey('Process', 'Digit7', true)).toBeUndefined();
  });
});

describe('読みを打つ単語のリスト', () => {
  const READINGS = new Map([
    ['写真', 'しゃしん'],
    ['学校', 'がっこう'],
  ]);
  const rules: Rules = { ...plainRules(['写真', '学校']), readings: READINGS };
  // 乱数が常に0なので、写真、学校、写真の順に並ぶ
  const alwaysFirst = () => 0;

  const typeReading = (text: string, typingRules: Rules = rules) => {
    let session = createSession(typingRules, alwaysFirst);
    for (const char of text) {
      session = press(session, char, typingRules, alwaysFirst);
    }
    return session;
  };

  it('最初の単語の読みを、打つ前の状態で持つ', () => {
    const session = createSession(rules, alwaysFirst);

    expect(session.ahead.startsWith('写真 学校 ')).toBe(true);
    expect(session.reading?.kanaDone).toBe('');
    expect(session.reading?.units.map((unit) => unit.kana)).toEqual(['しゃ', 'し', 'ん']);
  });

  it('区切りを打ち終えると、読みの打った部分が進む', () => {
    const session = typeReading('sya');

    expect(session.reading?.kanaDone).toBe('しゃ');
    expect(session.reading?.romajiDone).toBe('sya');
  });

  it('区切りの途中では、読みの打った部分は進まない', () => {
    const session = typeReading('sy');

    expect(session.reading?.kanaDone).toBe('');
    expect(session.reading?.romajiDone).toBe('sy');
    expect(session.missed).toBe(false);
  });

  it('別の綴りでも打てる', () => {
    const session = typeReading('shashi');

    expect(session.reading?.kanaDone).toBe('しゃし');
    expect(session.missCount).toBe(0);
  });

  it('どの綴りにも合わないキーは、進まずにミスになる', () => {
    const session = typeReading('sq');

    expect(session.reading?.romajiDone).toBe('s');
    expect(session.missed).toBe(true);
    expect(session.missCount).toBe(1);
  });

  it('読みを打っている間は、単語は打った部分に移らない', () => {
    const session = typeReading('syasi');

    expect(session.done).toBe('');
    expect(session.ahead.startsWith('写真 ')).toBe(true);
  });

  it('読みを打ち終えると、スペースを打たずに次の単語へ進む', () => {
    const session = typeReading('syasinn');

    expect(session.done).toBe('写真 ');
    expect(session.ahead.startsWith('学校 ')).toBe(true);
    expect(session.reading?.units.map((unit) => unit.kana)).toEqual(['が', 'っこ', 'う']);
    expect(session.wordCount).toBe(1);
  });

  it('スペースを打っても、ミスにならない', () => {
    const session = typeReading('sya ');

    expect(session.missCount).toBe(0);
    expect(session.reading?.romajiDone).toBe('sya');
  });

  it('大文字で打っても、同じ綴りとして受ける', () => {
    const session = typeReading('SYA');

    expect(session.reading?.kanaDone).toBe('しゃ');
  });

  it('打ったキーの数を、正しく打った数に数える', () => {
    const session = typeReading('syasinn');

    expect(session.typedCount).toBe(7);
  });

  it('大文字・数字・記号を混ぜる設定でも、単語をそのまま並べる', () => {
    const mixed: Rules = { ...rules, capitalRate: 1, numberRate: 1, symbolRate: 1 };

    const session = createSession(mixed, alwaysFirst);

    expect(session.ahead.startsWith('写真 学校 写真 ')).toBe(true);
  });

  it('ミスしても進む設定では、ガイドの綴りを1文字進めて、ミスに数える', () => {
    const session = typeReading('sq', { ...rules, advancesOnMiss: true });

    expect(session.reading?.romajiDone).toBe('sy');
    expect(session.missCount).toBe(1);
    expect(session.typedCount).toBe(1);
  });

  it('読みのない単語が並ぶときは例外を投げる', () => {
    const broken: Rules = { ...plainRules(['不明']), readings: READINGS };

    expect(() => createSession(broken, alwaysFirst)).toThrow();
  });
});

describe('firstWord', () => {
  it('最初のスペースまでを返す', () => {
    expect(firstWord('写真 学校 ')).toBe('写真');
  });

  it('スペースがないときは、全部を返す', () => {
    expect(firstWord('写真')).toBe('写真');
  });
});
