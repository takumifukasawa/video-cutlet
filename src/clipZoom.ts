import { kept } from "./crop";
import type { Clip } from "./model";

/** 寄り。from と to は素材の秒、x と y は映像の中の中心（0〜1）、scale は拡大率。 */
export type Zoom = {
  id: string;
  from: number;
  to: number;
  x: number;
  y: number;
  scale: number;
};
/** 見えている範囲。中心の位置と拡大率。 */
export type View = { x: number; y: number; k: number };

/** 寄る・戻るのにかける時間（タイムラインの秒）。 */
export const EASE = 0.4;
/** 寄りの最短の長さ（素材の秒）。 */
export const SHORTEST = 0.1;

const smooth = (n: number) => n * n * (3 - 2 * n);

/** 素材の time 秒での見え方。寄っていなければ undefined。重なるときは先に始まるものを使う。 */
export function viewAt(
  { zooms, speed, crop }: Pick<Clip, "zooms" | "speed" | "crop">,
  time: number,
): View | undefined {
  const z = zooms
    ?.filter((z) => time >= z.from && time < z.to)
    .reduce<Zoom | undefined>(
      (a, b) => (a && a.from <= b.from ? a : b),
      undefined,
    );
  if (!z) return;
  const ease = Math.min(EASE * speed, (z.to - z.from) / 2),
    p = smooth(Math.min(1, (time - z.from) / ease, (z.to - time) / ease)),
    // 拡大率を同じ割合で変えると、寄る速さが一定に見える。
    k = z.scale ** p,
    area = kept(crop),
    // 映像の外と切り取った部分が見えないように、中心を内側に留める。
    inside = (n: number, from: number, size: number) => {
      const to = from + size;
      return Math.min(
        to - (to - 0.5) / k,
        Math.max(from - (from - 0.5) / k, n),
      );
    };
  return {
    x: inside(z.x, area.x, area.w),
    y: inside(z.y, area.y, area.h),
    k,
  };
}
/** 映像の中の位置を、見えている範囲での位置（0〜1）に直す。 */
export const inView = (v: View | undefined, x: number, y: number) =>
  v ? [(x - v.x) * v.k + 0.5, (y - v.y) * v.k + 0.5] : [x, y];

/** クリップで使っている部分にかかる寄りを、始まる順に返す。 */
export const visibleZooms = ({
  zooms = [],
  start,
  end,
}: Pick<Clip, "zooms" | "start" | "end">) =>
  zooms
    .filter((z) => z.to > start && z.from < end)
    .sort((a, b) => a.from - b.from);
