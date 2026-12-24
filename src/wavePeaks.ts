/** 1 秒あたりの山の数。10 ミリ秒ごとに最大の振幅を 0〜255 で持つ。 */
export const RATE = 100;

/** from 秒から始まる音の山を peaks に書く。 */
export function addPeaks(
  peaks: Uint8Array,
  channels: Float32Array[],
  sampleRate: number,
  from: number,
) {
  const first = Math.round(from * RATE),
    size = sampleRate / RATE,
    samples = channels[0]?.length ?? 0;
  for (let n = 0; first + n < peaks.length && n * size < samples; n++) {
    const end = Math.min(samples, Math.round((n + 1) * size));
    let peak = 0;
    for (const data of channels)
      for (let i = Math.round(n * size); i < end; i++) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
    peaks[first + n] = Math.round(Math.min(1, peak) * 255);
  }
}

export type Shape = { left: number; width: number; path: string };
/**
 * クリップの波形のうち、クリップの左端から from〜to px の範囲を下端から伸びる面で描く。
 * zoom は 1 秒あたりの px。高さは 0〜1 で、小さな音も見えるように平方根で広げる。
 */
export function shape(
  peaks: Uint8Array,
  { start, end, speed }: { start: number; end: number; speed: number },
  zoom: number,
  from: number,
  to: number,
): Shape | null {
  const scale = (speed * RATE) / zoom,
    // 拡大時は山 1 つ、縮小時は 1px を 1 列にする。
    step = Math.max(1, 1 / scale),
    first = Math.max(0, Math.floor(from / step)),
    last = Math.ceil(Math.min(to, ((end - start) / speed) * zoom) / step);
  if (last <= first) return null;
  let path = "M0 1";
  for (let n = first; n < last; n++) {
    const at = start * RATE + n * step * scale,
      // 端数の誤差で隣の山を拾わないように丸める。
      a = Math.floor(at + 1e-6),
      b = Math.max(a + 1, Math.ceil(at + step * scale - 1e-6));
    let peak = 0;
    for (let i = a; i < b && i < peaks.length; i++)
      if (peaks[i] > peak) peak = peaks[i];
    const x = (n - first) * step,
      y = 1 - Math.sqrt(peak / 255);
    path += `L${+x.toFixed(2)} ${+y.toFixed(3)}H${+(x + step).toFixed(2)}`;
  }
  const width = (last - first) * step;
  return { left: first * step, width, path: path + `L${+width.toFixed(2)} 1Z` };
}
