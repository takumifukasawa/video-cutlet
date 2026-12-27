import type { TransformValue } from "./layerGeometry";

type Size = [number, number];
/** 映像の各辺から切り取る割合（0〜1）。 */
export type Crop = { left: number; top: number; right: number; bottom: number };
export const noCrop = (): Crop => ({ left: 0, top: 0, right: 0, bottom: 0 });
/** 向かい合う辺を合わせて切り取れる上限。 */
export const MOST = 0.9;

/** 残す範囲の左上と大きさ（映像に対する比率）。 */
export function kept(c?: Crop) {
  const { left, top, right, bottom } = c ?? noCrop();
  return { x: left, y: top, w: 1 - left - right, h: 1 - top - bottom };
}
/** 映像の枠の中心から、残す範囲の中心までのずれ（画面の px）。 */
function offset(
  { game: [, , a, b], zoom, rotation }: TransformValue,
  crop: Crop | undefined,
  [w, h]: Size,
) {
  const k = kept(crop),
    dx = (k.x + k.w / 2 - 0.5) * a * w * zoom,
    dy = (k.y + k.h / 2 - 0.5) * b * h * zoom,
    r = (rotation * Math.PI) / 180;
  return [
    dx * Math.cos(r) - dy * Math.sin(r),
    dx * Math.sin(r) + dy * Math.cos(r),
  ];
}
/** 残す範囲だけの枠。変形枠はこれを動かす。 */
export function toKept(
  v: TransformValue,
  crop: Crop | undefined,
  size: Size,
): TransformValue {
  if (!crop) return v;
  const [x, y, a, b] = v.game,
    k = kept(crop),
    [dx, dy] = offset(v, crop, size),
    [w, h] = [a * k.w, b * k.h];
  return {
    ...v,
    game: [
      x + a / 2 + dx / size[0] - w / 2,
      y + b / 2 + dy / size[1] - h / 2,
      w,
      h,
    ],
  };
}
/** 残す範囲の枠から、映像全体の枠を求める。toKept の逆。 */
export function fromKept(
  v: TransformValue,
  crop: Crop | undefined,
  size: Size,
): TransformValue {
  if (!crop) return v;
  const [x, y, w, h] = v.game,
    k = kept(crop),
    [a, b] = [w / k.w, h / k.h],
    whole = { ...v, game: [0, 0, a, b] },
    [dx, dy] = offset(whole, crop, size);
  return {
    ...v,
    game: [
      x + w / 2 - dx / size[0] - a / 2,
      y + h / 2 - dy / size[1] - b / 2,
      a,
      b,
    ],
  };
}
/** 残す範囲を画面の中央に置く。cover なら余白が出ない大きさ、そうでなければ全体が入る大きさにする。 */
export function placeKept(
  full: number[],
  crop: Crop | undefined,
  size: Size,
  cover: boolean,
): TransformValue {
  const k = kept(crop),
    [a, b] = [full[2] * k.w, full[3] * k.h],
    fit = cover ? Math.max(1 / a, 1 / b) : Math.min(1 / a, 1 / b),
    // 2px に満たない余白のために拡大しない。倍率の欄の上限を超えない。
    zoom = Math.abs(fit - 1) < 0.002 ? 1 : Math.min(4, fit);
  return fromKept(
    { game: [0.5 - a / 2, 0.5 - b / 2, a, b], zoom, rotation: 0 },
    crop,
    size,
  );
}
