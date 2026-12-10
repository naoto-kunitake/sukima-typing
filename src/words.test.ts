import { describe, expect, it } from 'vitest';

import { unitsFromKana } from './romaji';
import { CHOICES } from './settings-model';
import { readingsOf, selectWords } from './words';

describe('selectWords', () => {
  it('shortは4文字までの単語だけを返す', () => {
    expect(selectWords('common', 'short').every((word) => word.length <= 4)).toBe(true);
  });

  it('mediumは5文字と6文字の単語だけを返す', () => {
    expect(selectWords('common', 'medium').every((word) => word.length === 5 || word.length === 6)).toBe(true);
  });

  it('longは7文字以上の単語だけを返す', () => {
    expect(selectWords('common', 'long').every((word) => word.length >= 7)).toBe(true);
  });

  it('anyは、ほかの3つを合わせた数の単語を返す', () => {
    const parts = [selectWords('common', 'short'), selectWords('common', 'medium'), selectWords('common', 'long')];

    expect(selectWords('common', 'any')).toHaveLength(parts.reduce((total, words) => total + words.length, 0));
  });

  // 1語だけだと同じ単語が続き、0語だと打つものが作れない
  it.each(CHOICES.wordList.flatMap((list) => CHOICES.wordLength.map((length) => [list, length] as const)))(
    '%sの%sは、2つ以上の単語を返す',
    (list, length) => {
      expect(selectWords(list, length).length).toBeGreaterThanOrEqual(2);
    },
  );

  it('読みを打つリストのshortは、6打までで打てる単語だけを返す', () => {
    // 「愛」は1文字だが、aiの2打。「図書館」は3文字だが、tosyokannの9打
    const words = selectWords('japanese', 'short');

    expect(words).toContain('愛');
    expect(words).not.toContain('図書館');
  });

  it('読みを打つリストのmediumは、7打から12打の単語と句を返す', () => {
    const words = selectWords('japanese', 'medium');

    expect(words).toContain('図書館');
    expect(words).toContain('星がきれい');
    expect(words).not.toContain('急がば回れ');
  });

  it('読みを打つリストのlongは、13打以上の文を返す', () => {
    const words = selectWords('japanese', 'long');

    expect(words).toContain('急がば回れ');
    expect(words).not.toContain('星がきれい');
  });

  it('読みを打つリストの表記に、スペースはない', () => {
    expect(selectWords('japanese', 'any').filter((word) => word.includes(' '))).toEqual([]);
  });
});

describe('readingsOf', () => {
  it('英単語のリストには、読みがない', () => {
    expect(readingsOf('common')).toBeUndefined();
  });

  it('日本語のリストは、すべての単語に読みを持つ', () => {
    const readings = readingsOf('japanese');

    expect(selectWords('japanese', 'any').every((word) => readings?.has(word))).toBe(true);
  });

  it('日本語のリストに、同じ表記の単語はない', () => {
    expect(readingsOf('japanese')?.size).toBe(selectWords('japanese', 'any').length);
  });

  it('日本語のリストの読みは、すべてローマ字の綴りにできる', () => {
    const kanas = [...(readingsOf('japanese')?.values() ?? [])];

    expect(() => kanas.map(unitsFromKana)).not.toThrow();
  });

  // ある綴りが別の綴りの途中までと同じだと、打ち終えたのか途中なのかを決められない
  it('日本語のリストの読みの綴りは、ほかの綴りの書き出しにならない', () => {
    const units = [...(readingsOf('japanese')?.values() ?? [])].flatMap(unitsFromKana);

    const ambiguous = units.filter(({ candidates }) =>
      candidates.some((one) => candidates.some((other) => other !== one && other.startsWith(one))),
    );
    expect(ambiguous.map((unit) => unit.kana)).toEqual([]);
  });
});
