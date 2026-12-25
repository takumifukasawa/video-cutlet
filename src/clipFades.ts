import type { Clip } from "./model";

const lengthOf = (c: Clip) => (c.end - c.start) / c.speed;

/** 両端のフェードの長さ（秒）。クリップより長いときは、比率を保って縮める。 */
export function fit(fadeIn: number, fadeOut: number, length: number) {
  const k = Math.min(1, length / (fadeIn + fadeOut || 1));
  return { in: fadeIn * k, out: fadeOut * k };
}
export const clipFades = (c: Clip) =>
  fit(c.fadeIn ?? 0, c.fadeOut ?? 0, lengthOf(c));

/** t 秒での映像の濃さと音量の倍率。 */
export function fadeAt(c: Clip, t: number) {
  const fade = clipFades(c),
    past = t - c.at,
    left = lengthOf(c) - past;
  return Math.max(
    0,
    Math.min(1, fade.in ? past / fade.in : 1, fade.out ? left / fade.out : 1),
  );
}
