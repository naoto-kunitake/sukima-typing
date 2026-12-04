type Tone = { frequency: number; duration: number };

const KEY_TONE: Tone = { frequency: 1400, duration: 0.02 };
const MISS_TONE: Tone = { frequency: 220, duration: 0.09 };
// 音量が最大 (100) のときの大きさ。1にすると、ほかのアプリの音より大きく鳴る
const GAIN_MAX = 0.2;
const VOLUME_MAX = 100;
// 音の終わりを0まで下げきると、指数の変化が計算できない。聞こえない大きさで止める
const SILENT_GAIN = 0.0001;

let context: AudioContext | undefined;

// 音のファイルを同梱せず、その場で短い音を合成する
function play(tone: Tone, volume: number): void {
  // 0へ向かう指数の変化は計算できないので、音量が0のときは鳴らさない
  if (volume <= 0) return;
  context ??= new AudioContext();
  const start = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = tone.frequency;
  gain.gain.setValueAtTime((volume / VOLUME_MAX) * GAIN_MAX, start);
  gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, start + tone.duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + tone.duration);
}

export function playKeySound(volume: number): void {
  play(KEY_TONE, volume);
}

export function playMissSound(volume: number): void {
  play(MISS_TONE, volume);
}
