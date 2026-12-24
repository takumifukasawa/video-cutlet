import type { ItemRange } from "./itemRange";

type Placed = { id: string; at: number; locked?: boolean };
type Ranged = ItemRange & {
  id: string;
  cues?: { from: number; to: number }[];
};

/**
 * 選んだものを同じだけ動かす。返した関数に、元の位置からの差（秒）を渡す。
 * ロックしたクリップと、動画全体に出しているものは動かさない。どれかが 0 秒に着いたら止まる。
 */
export function groupMove(clips: Placed[], items: Ranged[], ids: string[]) {
  const chosen = <T extends { id: string }>(list: T[]) =>
      list.filter(({ id }) => ids.includes(id)),
    places = chosen(clips)
      .filter((c) => !c.locked)
      .map((c) => ({ c, at: c.at })),
    ranges = chosen(items)
      .filter((i) => !i.cues && (i.from !== undefined || i.to !== undefined))
      .map((i) => ({ i, from: i.from ?? 0, to: i.to })),
    cues = chosen(items)
      .flatMap((i) => i.cues ?? [])
      .map((c) => ({ c, from: c.from, to: c.to })),
    first = Math.min(
      ...places.map(({ at }) => at),
      ...[...ranges, ...cues].map(({ from }) => from),
    );
  return (delta: number) => {
    const d = Math.max(-first, delta);
    if (!Number.isFinite(d)) return;
    for (const { c, at } of places) c.at = at + d;
    for (const { i, from, to } of ranges) {
      i.from = from + d > 0.001 ? from + d : undefined;
      i.to = to === undefined ? undefined : to + d;
    }
    for (const { c, from, to } of cues) {
      c.from = from + d;
      c.to = to + d;
    }
  };
}
/** 重なりと隣り合わせをまとめた区間を、後ろから順に返す。 */
export function mergeSpans(spans: [number, number][]) {
  const out: [number, number][] = [];
  for (const [from, to] of spans.sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && from <= last[1] + 1e-6) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out.reverse();
}
