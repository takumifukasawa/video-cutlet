/** 倍率は 1 秒あたりの px。通常の範囲で、下限は長い動画に合わせてさらに下がる。 */
export const MIN_ZOOM = 10;
export const MAX_ZOOM = 300;
/** タイムラインの終わりより右に空ける幅（px）。 */
export const TAIL = 80;
/** 目盛りの間隔の候補（秒）。 */
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
/** 目盛りの文字が隣と重ならない間隔（px）。 */
const LABEL = 48;
/** スクロールのたびに描き直さないための区切り（px）。 */
const CHUNK = 256;

/** duration 秒が width px に収まる倍率。width は行の見出しを除いた表示幅。 */
export function fitZoom(duration: number, width: number) {
  if (!(duration > 0)) return MAX_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(1, width - TAIL) / duration);
}
export const minZoom = (duration: number, width: number) =>
  Math.min(MIN_ZOOM, fitZoom(duration, width));

/** スライダーの位置（0〜1）と倍率の変換。どの倍率でも、同じ移動量で同じ割合だけ変わる。 */
export const zoomAt = (position: number, min: number) =>
  min * (MAX_ZOOM / min) ** position;
export const zoomPosition = (zoom: number, min: number) =>
  Math.min(1, Math.max(0, Math.log(zoom / min) / Math.log(MAX_ZOOM / min)));

export const tickStep = (zoom: number) =>
  STEPS.find((step) => step * zoom >= LABEL) ??
  Math.ceil(LABEL / zoom / 3600) * 3600;

export type Range = { from: number; to: number };
/** 画面に見えている範囲（px）を、前後に余裕を持たせて区切りの倍数に広げる。 */
export const visibleRange = (left: number, width: number): Range => ({
  from: Math.max(0, (Math.floor(left / CHUNK) - 1) * CHUNK),
  to: (Math.ceil((left + width) / CHUNK) + 1) * CHUNK,
});
/** range に入る目盛りの時刻（秒）。 */
export function ticks(duration: number, zoom: number, range: Range) {
  const step = tickStep(zoom),
    first = Math.ceil(range.from / zoom / step),
    last = Math.floor(Math.min(duration, range.to / zoom) / step);
  return Array.from(
    { length: Math.max(0, last - first + 1) },
    (_, i) => (first + i) * step,
  );
}
