import { inView, type View } from "./clipZoom";
import { kept, type Crop } from "./crop";

type Placed = {
  /** 変形の中心、傾き（ラジアン）、倍率。 */
  cx: number;
  cy: number;
  angle: number;
  zoom: number;
  /** 変形前の、映像の位置と大きさ。 */
  left: number;
  top: number;
  fw: number;
  fh: number;
  view?: View;
  crop?: Crop;
};
/** 映像の中の位置が、切り取った後に残る範囲にあるか。 */
export function inside(crop: Crop | undefined, [x, y]: number[]) {
  const k = kept(crop);
  return x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h;
}
/** 画面の位置を、映像の中の位置（0〜1）に直す。 */
function toMovie(l: Placed, x: number, y: number) {
  const dx = (x - l.cx) / l.zoom,
    dy = (y - l.cy) / l.zoom,
    cos = Math.cos(l.angle),
    sin = Math.sin(l.angle);
  return [
    (l.cx + dx * cos + dy * sin - l.left) / l.fw,
    (l.cy - dx * sin + dy * cos - l.top) / l.fh,
  ];
}
/** 映像の中の位置を、画面の位置に直す。 */
function toCanvas(l: Placed, x: number, y: number) {
  const dx = (l.left + x * l.fw - l.cx) * l.zoom,
    dy = (l.top + y * l.fh - l.cy) * l.zoom,
    cos = Math.cos(l.angle),
    sin = Math.sin(l.angle);
  return [l.cx + dx * cos - dy * sin, l.cy + dx * sin + dy * cos];
}
/**
 * モザイクを、下にある映像の寄りに合わせて動かした位置と拡大率。
 * layers は手前から並べる。中心がどの映像にも無いときは、寄っている一番手前の映像に合わせる。
 */
export function followZoom(layers: Placed[], x: number, y: number) {
  const under =
    layers.find((l) => inside(l.crop, toMovie(l, x, y))) ??
    layers.find((l) => l.view);
  if (!under?.view) return { x, y, k: 1 };
  const [px, py] = toMovie(under, x, y),
    [vx, vy] = inView(under.view, px, py),
    [nx, ny] = toCanvas(under, vx, vy);
  return { x: nx, y: ny, k: under.view.k };
}
