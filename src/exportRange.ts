import { barOf, type ItemRange } from "./itemRange";
import { rippleTime } from "./ripple";

/** 書き出すコマの番号。first から last の手前まで。範囲が動画の外なら null。 */
export function exportFrames(
  range: ItemRange | undefined,
  duration: number,
  fps: number,
) {
  const { from, to } = barOf(range ?? {}, duration),
    all = Math.ceil(duration * fps - 1e-7),
    first = Math.round(from * fps),
    last = to >= duration ? all : Math.min(all, Math.round(to * fps));
  if (first >= all) return null;
  return { first, last: Math.max(first + 1, last), all };
}
/** 切った端に付ける音のフェード（秒）。途中から始まる音の雑音を防ぐ。 */
const FADE = 0.005;
/** 音声から from 秒以降を取り出す。cut は終わりを途中で切ったか。 */
export function sliceSound(sound: AudioBuffer, from: number, cut: boolean) {
  const rate = sound.sampleRate,
    start = Math.round(from * rate);
  if (!start && !cut) return sound;
  const next = new AudioBuffer({
      length: sound.length - start,
      numberOfChannels: sound.numberOfChannels,
      sampleRate: rate,
    }),
    n = Math.min(Math.round(FADE * rate), next.length >> 1);
  for (let ch = 0; ch < sound.numberOfChannels; ch++) {
    const data = next.getChannelData(ch);
    data.set(sound.getChannelData(ch).subarray(start));
    for (let i = 0; i < n; i++) {
      if (start) data[i] *= i / n;
      if (cut) data[data.length - 1 - i] *= i / n;
    }
  }
  return next;
}
/** 「削除して詰める」に合わせて動かす。範囲のすべてが除かれたら、指定を外す。 */
export function rippleRange(
  range: ItemRange | undefined,
  from: number,
  to: number,
): ItemRange | undefined {
  if (!range) return;
  const move = (t?: number) =>
      t === undefined ? undefined : rippleTime(t, from, to),
    next = { from: move(range.from), to: move(range.to) };
  return (next.to ?? Infinity) > (next.from ?? 0) ? next : undefined;
}
