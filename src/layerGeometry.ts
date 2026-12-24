import { extent, type Lines } from "./transformSnap";

type Vec = [number, number];
/** 位置と大きさ（画面に対する比率）、枠の中心を基準にした倍率と角度。 */
export type TransformValue = { game: number[]; zoom: number; rotation: number };

export const cloneTransform = (t: TransformValue): TransformValue => ({
  game: [...t.game],
  zoom: t.zoom,
  rotation: t.rotation,
});

/** box の中に縦横比を保って収めた映像の範囲。ずれが 2px 未満なら box をそのまま使う。 */
export function fitBox(box: number[], video: Vec, [w, h]: Vec) {
  const [x, y, a, b] = box,
    f = Math.min((a * w) / video[0], (b * h) / video[1]),
    dx = a * w - video[0] * f,
    dy = b * h - video[1] * f;
  if (!Number.isFinite(f) || (dx < 2 && dy < 2)) return [...box];
  return [x + dx / 2 / w, y + dy / 2 / h, a - dx / w, b - dy / h];
}

/** 画面上の枠。中心と、回転前の幅・高さの半分（px）。 */
export function frameOf({ game, zoom }: TransformValue, [w, h]: Vec) {
  const [x, y, a, b] = game;
  return {
    cx: (x + a / 2) * w,
    cy: (y + b / 2) * h,
    a: (a * w * zoom) / 2,
    b: (b * h * zoom) / 2,
  };
}

/** 点を含む枠のうち、一番手前のもの。layers は手前から並べる。 */
export function layerAt<T extends { value: TransformValue }>(
  layers: T[],
  [px, py]: Vec,
  size: Vec,
) {
  return layers.find(({ value }) => {
    const { cx, cy, a, b } = frameOf(value, size),
      angle = (value.rotation * Math.PI) / 180,
      dx = px - cx,
      dy = py - cy;
    return (
      Math.abs(dx * Math.cos(angle) + dy * Math.sin(angle)) <= a &&
      Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle)) <= b
    );
  });
}

/** 枠を囲む、画面に平行な長方形の両端と中央。スナップの相手に使う。 */
export function layerLines(values: TransformValue[], size: Vec): Lines {
  const lines: Lines = { x: [], y: [] };
  for (const value of values) {
    const { cx, cy, a, b } = frameOf(value, size),
      [ex, ey] = extent(a, b, value.rotation);
    lines.x.push(cx - ex, cx, cx + ex);
    lines.y.push(cy - ey, cy, cy + ey);
  }
  return lines;
}
