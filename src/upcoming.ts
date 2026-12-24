import type { Clip } from "./model";

/** 次のクリップを読み込み始める時間（秒）。 */
const AHEAD = 1;
export type Layer = { c: Clip; time: number };

/** これから始まるクリップ。wait は始まるまでの秒数。 */
export function upcoming(clips: Clip[], active: Layer[], t: number) {
  return clips
    .map((c) => ({ c, wait: c.at - t }))
    .filter(
      ({ c, wait }) =>
        wait > 0 &&
        wait <= AHEAD &&
        // 同じ素材の続きなら、再生中の動画をそのまま使える。
        !active.some(
          ({ c: a, time }) =>
            a.take === c.take &&
            a.speed === c.speed &&
            Math.abs(time + wait * a.speed - c.start) < 0.001,
        ),
    );
}
