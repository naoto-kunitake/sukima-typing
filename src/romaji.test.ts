import { describe, expect, it } from 'vitest';

import { guideFrom, unitsFromKana } from './romaji';

function candidatesOf(kana: string): readonly string[] {
  const [unit] = unitsFromKana(kana);
  return unit?.candidates ?? [];
}

describe('unitsFromKana', () => {
  it('かなを1文字ずつの区切りにする', () => {
    expect(unitsFromKana('そら').map((unit) => unit.kana)).toEqual(['そ', 'ら']);
  });

  it('拗音は2文字で1つの区切りにする', () => {
    expect(unitsFromKana('しゃしん').map((unit) => unit.kana)).toEqual(['しゃ', 'し', 'ん']);
  });

  it('1つのかなに、複数の綴りを持たせる', () => {
    expect(candidatesOf('し')).toEqual(['si', 'shi', 'ci']);
  });

  it('拗音は、1文字ずつに分けた綴りでも打てる', () => {
    expect(candidatesOf('しゃ')).toEqual(expect.arrayContaining(['sya', 'sha', 'sixya', 'shilya']));
  });

  it('「っ」は次の区切りとまとめ、次の綴りの先頭を重ねて打てる', () => {
    const [unit] = unitsFromKana('っか');

    expect(unit?.kana).toBe('っか');
    expect(unit?.candidates).toEqual(expect.arrayContaining(['kka', 'cca']));
  });

  it('「っ」は単独の綴りでも打てる', () => {
    expect(candidatesOf('っか')).toEqual(expect.arrayContaining(['xtuka', 'ltuka', 'xtsuka', 'ltsuka']));
  });

  it('な行の前の「っ」は、重ねて打てない', () => {
    expect(candidatesOf('っな')).not.toContain('nna');
  });

  it('子音の前の「ん」は、nを1つでも2つでも打てる', () => {
    expect(candidatesOf('んか')).toEqual(expect.arrayContaining(['nka', 'nnka', 'xnka']));
  });

  it('母音の前の「ん」は、nを1つでは打てない', () => {
    expect(candidatesOf('んい')).toEqual(['nni', 'xni']);
  });

  it('な行の前の「ん」は、nを1つでは打てない', () => {
    expect(candidatesOf('んな')).toEqual(['nnna', 'xnna']);
  });

  it('や行の前の「ん」は、nを1つでは打てない', () => {
    expect(candidatesOf('んや')).toEqual(['nnya', 'xnya']);
  });

  it('最後の「ん」は、nを1つでは打てない', () => {
    expect(candidatesOf('ん')).toEqual(['nn', 'xn']);
  });

  it('「ん」と「っ」が続いても、まとめて1つの区切りにする', () => {
    expect(unitsFromKana('んっか').map((unit) => unit.kana)).toEqual(['んっか']);
  });

  it('長音と句読点は、同じ位置のキーの記号で打つ', () => {
    expect(unitsFromKana('ー、。').map((unit) => unit.candidates)).toEqual([['-'], [','], ['.']]);
  });

  it('綴りのないかなは例外を投げる', () => {
    expect(() => unitsFromKana('漢')).toThrow();
  });

  // ある綴りが別の綴りの途中までと同じだと、打ち終えたのか途中なのかを決められない
  it.each(['しゃ', 'じゃ', 'ちぇ', 'うぃ', 'つぁ', 'んか', 'んしゃ', 'っしゃ', 'っち', 'んっか', 'んう'])(
    '%sの綴りは、ほかの綴りの書き出しにならない',
    (kana) => {
      const candidates = candidatesOf(kana);

      const prefixes = candidates.filter((one) => candidates.some((other) => other !== one && other.startsWith(one)));
      expect(prefixes).toEqual([]);
    },
  );
});

describe('guideFrom', () => {
  it('何も打っていないときは、先頭の綴りを並べる', () => {
    expect(guideFrom(unitsFromKana('しゃしん'), '')).toBe('syasinn');
  });

  it('別の綴りで打ち始めたら、その綴りの続きを出す', () => {
    expect(guideFrom(unitsFromKana('しゃしん'), 'sh')).toBe('asinn');
  });

  it('子音の前の「ん」は、nを1つで出す', () => {
    expect(guideFrom(unitsFromKana('てんき'), '')).toBe('tenki');
  });

  it('nを2つ打ったら、その続きを出す', () => {
    expect(guideFrom(unitsFromKana('んき'), 'nn')).toBe('ki');
  });

  it('「っ」は、次の綴りの先頭を重ねて出す', () => {
    expect(guideFrom(unitsFromKana('がっこう'), '')).toBe('gakkou');
  });
});
