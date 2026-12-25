import { barOf, type ItemRange } from "./itemRange";

type ClipLike = {
  id: string;
  row?: string;
  at: number;
  start: number;
  end: number;
  speed: number;
};
type ItemLike = ItemRange & { id: string; row?: string; cues?: unknown[] };
type Thing = ClipLike | ItemLike;
/** tracks は行の ID を手前から並べたもの。 */
export type Rows = {
  tracks: string[];
  clips: ClipLike[];
  visual: { items: ItemLike[] };
};
/** これより短い重なりは、計算の誤差とみなす（秒）。 */
const TOUCH = 0.001;

const isClip = (o: Thing): o is ClipLike => "at" in o;
/** 行の中で占める区間。字幕は 1 行を丸ごと使う。 */
export function spanOf(o: Thing): [number, number] {
  if (isClip(o)) return [o.at, o.at + (o.end - o.start) / o.speed];
  if (o.cues) return [0, Infinity];
  const { from, to } = barOf(o, Infinity);
  return [from, to];
}
const all = (p: Rows): Thing[] => [...p.clips, ...p.visual.items];
export const inRow = (p: Rows, row: string) =>
  all(p).filter((o) => o.row === row);
const isFree = (others: Thing[], [from, to]: [number, number]) =>
  others.every((o) => {
    const [a, b] = spanOf(o);
    return to <= a + TOUCH || from >= b - TOUCH;
  });
/** その行の区間が空いているか。o 自身は数えない。 */
export const fits = (p: Rows, row: string, o: Thing, span = spanOf(o)) =>
  isFree(
    inRow(p, row).filter((other) => other.id !== o.id),
    span,
  );
/** 同じ行の隣に当たらずに伸ばせる範囲（秒）。 */
export function room(p: Rows, o: Thing): [number, number] {
  const [from, to] = spanOf(o),
    spans = inRow(p, o.row!)
      .filter((other) => other.id !== o.id)
      .map(spanOf);
  return [
    Math.max(0, ...spans.filter(([, b]) => b <= from + TOUCH).map((s) => s[1])),
    Math.min(...spans.filter(([a]) => a >= to - TOUCH).map((s) => s[0])),
  ];
}
/** index の位置に新しい行を作って移す。 */
export function toNewRow(p: Rows, o: Thing, index: number, id: string) {
  p.tracks.splice(index, 0, id);
  o.row = id;
}
/** 行へ移す。区間が空いていなければ、その上か下に新しい行を作る。 */
export function toRow(
  p: Rows,
  o: Thing,
  row: string,
  below: boolean,
  id: string,
) {
  if (fits(p, row, o)) o.row = row;
  else toNewRow(p, o, p.tracks.indexOf(row) + (below ? 1 : 0), id);
}
/** 2 つのものの行を入れ替える。 */
export function swapRows(p: Rows, a: Thing, b: Thing) {
  const [m, n] = [a, b].map((o) => p.tracks.indexOf(o.row!));
  [p.tracks[m], p.tracks[n]] = [p.tracks[n], p.tracks[m]];
}
/** 今の行の並びを覚え、そこへ戻す関数を返す。 */
export function keepRows(p: Rows) {
  const tracks = [...p.tracks],
    rows = all(p).map((o) => [o, o.row] as const);
  return () => {
    p.tracks = [...tracks];
    for (const [o, row] of rows) o.row = row;
  };
}
/**
 * 行の無いものに行を作り、同じ行で重なったものを上の新しい行へ移し、空の行を除く。
 * 新しいクリップは一番手前のクリップの上、新しい文字・画像・図形は一番上に置く。
 * clips は手前から、items は奥から並ぶように揃える。同じ行の中は時刻の順にする。
 */
export function tidyRows(p: Rows, newId: () => string) {
  const placed = new Map<string, Thing[]>(p.tracks.map((id) => [id, []])),
    spill = new Map<string, string[]>();
  for (const o of [...p.clips].reverse().concat(p.visual.items as never[])) {
    if (!o.row || !placed.has(o.row)) {
      const front = p.tracks.findIndex((id) =>
        p.clips.some((c) => c.row === id),
      );
      toNewRow(
        p,
        o,
        !isClip(o) ? 0 : front < 0 ? p.tracks.length : front,
        newId(),
      );
      placed.set(o.row!, [o]);
      continue;
    }
    const over = spill.get(o.row) ?? [],
      rows = [o.row, ...over],
      row = rows.find((id) => isFree(placed.get(id)!, spanOf(o)));
    if (row) {
      o.row = row;
      placed.get(row)!.push(o);
      continue;
    }
    spill.set(o.row, over);
    toNewRow(p, o, p.tracks.indexOf(rows.at(-1)!), newId());
    over.push(o.row);
    placed.set(o.row, [o]);
  }
  p.tracks = p.tracks.filter((id) => placed.get(id)!.length);
  const order = new Map(p.tracks.map((id, n) => [id, n])),
    n = (o: Thing) => order.get(o.row!)!;
  const early = (a: Thing, b: Thing) => spanOf(a)[0] - spanOf(b)[0];
  p.clips.sort((a, b) => n(a) - n(b) || early(a, b));
  p.visual.items.sort((a, b) => n(b) - n(a) || early(a, b));
}

/** 行の端からこの距離（px）までは、行と行の間を指したとみなす。 */
const EDGE = 6;
/**
 * 縦の位置 y が指す行。between なら、index は新しい行を入れる位置。
 * 元の行の中にいる間は動かさない。
 */
export function rowAt(
  rects: { top: number; bottom: number }[],
  y: number,
  own: number,
): { index: number; between: boolean } {
  if (y >= rects[own].top && y <= rects[own].bottom)
    return { index: own, between: false };
  const k = rects.findIndex((r) => y <= r.bottom);
  if (k < 0) return { index: rects.length, between: true };
  if (y - rects[k].top < EDGE) return { index: k, between: true };
  if (rects[k].bottom - y < EDGE) return { index: k + 1, between: true };
  return { index: k, between: false };
}
