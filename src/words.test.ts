import { describe, expect, it } from 'vitest';

import { CHOICES } from './settings-model';
import { selectWords } from './words';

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
});
