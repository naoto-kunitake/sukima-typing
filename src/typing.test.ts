import { describe, expect, it } from 'vitest';

import { charFromKey, createSession, press } from './typing';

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
  let session = createSession(words, random);
  for (const char of text) {
    session = press(session, char, words, random);
  }
  return session;
}

describe('createSession', () => {
  it('リストの単語を、スペースで区切って並べる', () => {
    const session = createSession(WORDS, sequence());

    const words = session.ahead.trimEnd().split(' ');
    expect(words.every((word) => WORDS.includes(word))).toBe(true);
  });

  it('最後の単語の後にもスペースを置く', () => {
    const session = createSession(WORDS, sequence());

    expect(session.ahead.endsWith(' ')).toBe(true);
  });

  it('何も打っていない状態で始まる', () => {
    const session = createSession(WORDS, sequence());

    expect(session.done).toBe('');
    expect(session.missed).toBe(false);
  });

  it('同じ単語を続けて並べない', () => {
    // 乱数が常に同じ値でも続かないことを見る。直前の単語を除く処理がなければ、同じ単語が並び続ける
    const alwaysFirst = () => 0;
    const words = createSession(WORDS, alwaysFirst).ahead.trim().split(' ');

    const repeated = words.filter((word, index) => word === words[index - 1]);
    expect(repeated).toEqual([]);
  });

  it('単語が1つだけでも並べられる', () => {
    const session = createSession(['solo'], sequence());

    expect(session.ahead.startsWith('solo solo ')).toBe(true);
  });

  it('全部同じ単語でも並べられる', () => {
    const session = createSession(['same', 'same'], sequence());

    expect(session.ahead.startsWith('same same ')).toBe(true);
  });

  it('単語が1つもないときは例外を投げる', () => {
    expect(() => createSession([], sequence())).toThrow();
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
    let session = createSession(WORDS, random);
    let shortest = session.ahead.length;
    for (let count = 0; count < 1000; count += 1) {
      session = press(session, session.ahead.charAt(0), WORDS, random);
      shortest = Math.min(shortest, session.ahead.length);
    }

    expect(shortest).toBeGreaterThan(0);
  });

  it('打ち続けても、打った部分が伸び続けない', () => {
    const random = sequence();
    let session = createSession(WORDS, random);
    const lengths: number[] = [];
    for (let count = 1; count <= 1000; count += 1) {
      session = press(session, session.ahead.charAt(0), WORDS, random);
      if (count === 500 || count === 1000) lengths.push(session.done.length);
    }

    expect(lengths[0]).toBe(lengths[1]);
  });

  it('渡した状態を書き換えない', () => {
    const before = createSession(WORDS, sequence());
    const snapshot = { ...before };

    press(before, 'a', WORDS, sequence());

    expect(before).toEqual(snapshot);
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
});
