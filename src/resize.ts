import type { TransformValue } from "./layerGeometry";

type Size = [number, number];
/** 文字、手、角丸、影の寸法は、画面の短い辺をこの長さとしたときの px で持つ。 */
const BASE = 1600;
/** 寸法を画面の px に直す倍率。 */
export const unit = (w: number, h: number) => Math.min(w, h) / BASE;

/** 書き出せる幅と高さは 2 の倍数。 */
export const MIN_SIDE = 16;
export const MAX_SIDE = 7680;
export const side = (n: number) =>
  Math.min(MAX_SIDE, Math.max(MIN_SIDE, Math.round(n / 2) * 2));

/**
 * 画面サイズを変えたときの枠。中心の位置（画面に対する比率）と、
 * 画面に収めた大きさに対する比率を保つ。映像の縦横比は変えない。
 */
export function refit(
  { game: [x, y, a, b], ...rest }: TransformValue,
  [tw, th]: Size,
  [w0, h0]: Size,
  [w1, h1]: Size,
): TransformValue {
  const f = Math.min(w1 / tw, h1 / th) / Math.min(w0 / tw, h0 / th),
    na = (a * w0 * f) / w1,
    nb = (b * h0 * f) / h1;
  return {
    ...rest,
    game: [x + a / 2 - na / 2, y + b / 2 - nb / 2, na, nb],
  };
}
