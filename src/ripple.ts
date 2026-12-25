import type { Clip } from "./model";

/** 1 コマに満たない切れ端は残さない（秒）。 */
const SLIVER = 1 / 120;
/** 隣り合うだけのクリップを、計算の誤差で切らないための幅（秒）。 */
const TOUCH = 1e-6;

/**
 * from 秒から to 秒までを全レイヤーから取り除き、後ろを前へ詰める。
 * ロックしたクリップは動かさない。切った端のフェードは外す。元の配列とクリップは変更しない。
 */
export function rippleCut(
  clips: Clip[],
  from: number,
  to: number,
  copy: (c: Clip, values: Partial<Clip>) => Clip,
  newId: () => string,
): Clip[] {
  return clips.flatMap((c) => {
    const end = c.at + (c.end - c.start) / c.speed;
    if (c.locked || end <= from + TOUCH) return [c];
    if (c.at >= to - TOUCH) return [copy(c, { at: c.at - (to - from) })];
    const parts: Clip[] = [];
    if (from - c.at > SLIVER)
      parts.push(
        copy(c, {
          end: c.start + (from - c.at) * c.speed,
          fadeOut: undefined,
        }),
      );
    if (end - to > SLIVER)
      parts.push(
        copy(c, {
          at: from,
          start: c.start + (to - c.at) * c.speed,
          fadeIn: undefined,
          // 前半が残るときだけ、後半を別のクリップにする。
          id: parts.length ? newId() : c.id,
        }),
      );
    return parts;
  });
}
/** 取り除いた後の再生位置。 */
export const rippleTime = (t: number, from: number, to: number) =>
  t <= from ? t : Math.max(from, t - (to - from));
