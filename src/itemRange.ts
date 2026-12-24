import { rippleTime } from "./ripple";
import { snapAt } from "./snap";

/** 文字・画像・図形を表示する区間（秒）。from が無ければ最初から、to が無ければ最後まで。 */
export type ItemRange = { from?: number; to?: number };
/** 区間の最短の長さ（秒）。 */
const SHORTEST = 0.05;

export const itemsAt = <T extends ItemRange>(items: T[], t: number) =>
  items.filter((i) => t >= (i.from ?? 0) && t < (i.to ?? Infinity));

/** タイムライン上のバーの両端。動画より後ろにある区間も操作できるように、最短の長さは残す。 */
export function barOf({ from = 0, to }: ItemRange, duration: number) {
  return { from, to: Math.max(from + SHORTEST, to ?? duration) };
}
/** 最初と最後に届いた端は記録せず、動画の長さが変わっても端まで表示する。 */
function normal(from: number, to: number, duration: number): ItemRange {
  return {
    from: from > 0.001 ? from : undefined,
    to: to < duration - 0.001 || from >= duration ? to : undefined,
  };
}
/** ドラッグした後の区間。edge が無ければ長さを保って動かす。 */
export function dragRange(
  range: ItemRange,
  edge: string | undefined,
  delta: number,
  duration: number,
  snap?: { edges: number[]; zoom: number },
): ItemRange {
  const { from, to } = barOf(range, duration),
    near = (t: number, length: number) =>
      snap ? snapAt(t, length, snap.edges, snap.zoom) : t;
  if (edge === "left")
    return normal(
      Math.min(to - SHORTEST, Math.max(0, near(from + delta, 0))),
      to,
      duration,
    );
  if (edge === "right")
    return normal(
      from,
      Math.max(from + SHORTEST, near(to + delta, 0)),
      duration,
    );
  const start = Math.max(0, near(Math.max(0, from + delta), to - from));
  return normal(start, start + to - from, duration);
}
/** 「削除して詰める」に合わせて区間を詰める。区間のすべてが除かれたものは消す。 */
export const rippleItems = <T extends ItemRange>(
  items: T[],
  from: number,
  to: number,
) =>
  items.flatMap((i) => {
    if (i.from === undefined && i.to === undefined) return [i];
    const next = {
      ...i,
      from: i.from === undefined ? undefined : rippleTime(i.from, from, to),
      to: i.to === undefined ? undefined : rippleTime(i.to, from, to),
    };
    return (next.to ?? Infinity) - (next.from ?? 0) < SHORTEST ? [] : [next];
  });
