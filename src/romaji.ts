// candidatesの先頭を、ガイドに出す綴りにする
export type Unit = {
  kana: string;
  candidates: readonly string[];
};

// 先頭の綴りは、打鍵数が少ないもの (し=si、ふ=fu、じ=ji、じゃ=ja)
const SPELLINGS: Record<string, readonly string[]> = {
  あ: ['a'],
  い: ['i'],
  う: ['u', 'wu'],
  え: ['e'],
  お: ['o'],
  か: ['ka', 'ca'],
  き: ['ki'],
  く: ['ku', 'cu', 'qu'],
  け: ['ke'],
  こ: ['ko', 'co'],
  さ: ['sa'],
  し: ['si', 'shi', 'ci'],
  す: ['su'],
  せ: ['se', 'ce'],
  そ: ['so'],
  た: ['ta'],
  ち: ['ti', 'chi'],
  つ: ['tu', 'tsu'],
  て: ['te'],
  と: ['to'],
  な: ['na'],
  に: ['ni'],
  ぬ: ['nu'],
  ね: ['ne'],
  の: ['no'],
  は: ['ha'],
  ひ: ['hi'],
  ふ: ['fu', 'hu'],
  へ: ['he'],
  ほ: ['ho'],
  ま: ['ma'],
  み: ['mi'],
  む: ['mu'],
  め: ['me'],
  も: ['mo'],
  や: ['ya'],
  ゆ: ['yu'],
  よ: ['yo'],
  ら: ['ra'],
  り: ['ri'],
  る: ['ru'],
  れ: ['re'],
  ろ: ['ro'],
  わ: ['wa'],
  を: ['wo'],
  が: ['ga'],
  ぎ: ['gi'],
  ぐ: ['gu'],
  げ: ['ge'],
  ご: ['go'],
  ざ: ['za'],
  じ: ['ji', 'zi'],
  ず: ['zu'],
  ぜ: ['ze'],
  ぞ: ['zo'],
  だ: ['da'],
  ぢ: ['di'],
  づ: ['du'],
  で: ['de'],
  ど: ['do'],
  ば: ['ba'],
  び: ['bi'],
  ぶ: ['bu'],
  べ: ['be'],
  ぼ: ['bo'],
  ぱ: ['pa'],
  ぴ: ['pi'],
  ぷ: ['pu'],
  ぺ: ['pe'],
  ぽ: ['po'],
  ゔ: ['vu'],
  ぁ: ['xa', 'la'],
  ぃ: ['xi', 'li'],
  ぅ: ['xu', 'lu'],
  ぇ: ['xe', 'le'],
  ぉ: ['xo', 'lo'],
  ゃ: ['xya', 'lya'],
  ゅ: ['xyu', 'lyu'],
  ょ: ['xyo', 'lyo'],
  ー: ['-'],
  '、': [','],
  '。': ['.'],
  きゃ: ['kya'],
  きゅ: ['kyu'],
  きょ: ['kyo'],
  しゃ: ['sya', 'sha'],
  しゅ: ['syu', 'shu'],
  しょ: ['syo', 'sho'],
  しぇ: ['sye', 'she'],
  ちゃ: ['tya', 'cha', 'cya'],
  ちゅ: ['tyu', 'chu', 'cyu'],
  ちょ: ['tyo', 'cho', 'cyo'],
  ちぇ: ['tye', 'che', 'cye'],
  にゃ: ['nya'],
  にゅ: ['nyu'],
  にょ: ['nyo'],
  ひゃ: ['hya'],
  ひゅ: ['hyu'],
  ひょ: ['hyo'],
  みゃ: ['mya'],
  みゅ: ['myu'],
  みょ: ['myo'],
  りゃ: ['rya'],
  りゅ: ['ryu'],
  りょ: ['ryo'],
  ぎゃ: ['gya'],
  ぎゅ: ['gyu'],
  ぎょ: ['gyo'],
  じゃ: ['ja', 'zya', 'jya'],
  じゅ: ['ju', 'zyu', 'jyu'],
  じょ: ['jo', 'zyo', 'jyo'],
  じぇ: ['je', 'zye', 'jye'],
  びゃ: ['bya'],
  びゅ: ['byu'],
  びょ: ['byo'],
  ぴゃ: ['pya'],
  ぴゅ: ['pyu'],
  ぴょ: ['pyo'],
  ふぁ: ['fa'],
  ふぃ: ['fi'],
  ふぇ: ['fe'],
  ふぉ: ['fo'],
  てぃ: ['thi'],
  でぃ: ['dhi'],
  でゅ: ['dhu'],
  とぅ: ['twu'],
  うぃ: ['wi', 'whi'],
  うぇ: ['we', 'whe'],
  うぉ: ['who'],
  ゔぁ: ['va'],
  ゔぃ: ['vi'],
  ゔぇ: ['ve'],
  ゔぉ: ['vo'],
  くぁ: ['qa'],
  くぃ: ['qi'],
  くぇ: ['qe'],
  くぉ: ['qo'],
  つぁ: ['tsa'],
  つぃ: ['tsi'],
  つぇ: ['tse'],
  つぉ: ['tso'],
};

const SMALL_TSU_SPELLINGS = ['xtu', 'ltu', 'xtsu', 'ltsu'];
const N_SPELLINGS = ['nn', 'xn'];
// この文字で始まる綴りの前では、nを1つだけ打っても「ん」にならない (naは「な」、nyaは「にゃ」になる)
const N_BLOCKERS = 'aiueony';
// この文字で始まる綴りの前では、同じ文字を重ねても「っ」にならない
const DOUBLING_BLOCKERS = 'aiueon-,.';

function combine(heads: readonly string[], tails: readonly string[]): string[] {
  return heads.flatMap((head) => tails.map((tail) => head + tail));
}

function spellingsOf(kana: string): readonly string[] {
  const spellings = SPELLINGS[kana];
  if (spellings === undefined) {
    throw new Error(`no romaji spelling for ${kana}`);
  }
  return spellings;
}

// 2文字の区切り (しゃ) は、まとめた綴り (sya) に加えて、1文字ずつの綴り (si + xya) でも打てる
function plainUnit(kana: string): Unit {
  const [first, second] = kana;
  if (first === undefined || second === undefined) {
    return { kana, candidates: spellingsOf(kana) };
  }
  return { kana, candidates: [...spellingsOf(kana), ...combine(spellingsOf(first), spellingsOf(second))] };
}

// 「ん」と「っ」は、次の区切りの綴りで打ち方が決まる。次の区切りとまとめて1つの区切りにする。
// 分けたままだと、nを1つ打った時点で、「ん」を打ち終えたのか、nnの途中なのかを決められない
function withN(next: Unit | undefined): Unit {
  if (next === undefined) return { kana: 'ん', candidates: N_SPELLINGS };
  const single = next.candidates.filter((spelling) => !N_BLOCKERS.includes(spelling.charAt(0)));
  return {
    kana: `ん${next.kana}`,
    candidates: [...combine(['n'], single), ...combine(N_SPELLINGS, next.candidates)],
  };
}

function withSmallTsu(next: Unit | undefined): Unit {
  if (next === undefined) return { kana: 'っ', candidates: SMALL_TSU_SPELLINGS };
  const doubled = next.candidates
    .filter((spelling) => !DOUBLING_BLOCKERS.includes(spelling.charAt(0)))
    .map((spelling) => spelling.charAt(0) + spelling);
  return {
    kana: `っ${next.kana}`,
    candidates: [...doubled, ...combine(SMALL_TSU_SPELLINGS, next.candidates)],
  };
}

function splitKana(kana: string): string[] {
  const parts: string[] = [];
  let index = 0;
  while (index < kana.length) {
    const pair = kana.slice(index, index + 2);
    const part = pair.length === 2 && Object.hasOwn(SPELLINGS, pair) ? pair : kana.charAt(index);
    parts.push(part);
    index += part.length;
  }
  return parts;
}

export function unitsFromKana(kana: string): Unit[] {
  const units: Unit[] = [];
  // 前から作ると、「ん」と「っ」が取り込む次の区切りがまだできていない
  for (const part of splitKana(kana).reverse()) {
    if (part === 'ん') {
      units.unshift(withN(units.shift()));
    } else if (part === 'っ') {
      units.unshift(withSmallTsu(units.shift()));
    } else {
      units.unshift(plainUnit(part));
    }
  }
  return units;
}

// typedは、先頭の区切りの中で打ち終えた綴り。その続きから最後までの、ガイドに出す綴りを返す
export function guideFrom(units: readonly Unit[], typed: string): string {
  const spellings = units.map((unit, index) => {
    const prefix = index === 0 ? typed : '';
    return unit.candidates.find((candidate) => candidate.startsWith(prefix)) ?? '';
  });
  return spellings.join('').slice(typed.length);
}
