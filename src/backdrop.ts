import type { Crop } from "./crop";
import { kept } from "./crop";

/** ぼかした絵の短い辺（px）。小さく作って引き伸ばすので、書き出すサイズによらず同じ見た目になる。 */
const SHORT = 90;
const BLUR = 4;
let small: HTMLCanvasElement | undefined;

/** 映像をぼかして画面全体に敷く。寄りには合わせず、動かさない。 */
export function drawBackdrop(
  g: CanvasRenderingContext2D,
  source: CanvasImageSource,
  video: [number, number],
  crop: Crop | undefined,
  [W, H]: [number, number],
  alpha: number,
) {
  const f = SHORT / Math.min(W, H),
    w = Math.max(1, Math.round(W * f)),
    h = Math.max(1, Math.round(H * f)),
    k = kept(crop),
    // 端が暗くならないように、ぼかす幅だけ画面の外まで広げる。
    fit = Math.max(
      (w + BLUR * 6) / (video[0] * k.w),
      (h + BLUR * 6) / (video[1] * k.h),
    ),
    [vw, vh] = [video[0] * fit, video[1] * fit];
  small ??= document.createElement("canvas");
  if (small.width !== w || small.height !== h) {
    small.width = w;
    small.height = h;
  }
  const to = small.getContext("2d", { alpha: false })!;
  to.filter = `blur(${BLUR}px)`;
  to.drawImage(
    source,
    w / 2 - (k.x + k.w / 2) * vw,
    h / 2 - (k.y + k.h / 2) * vh,
    vw,
    vh,
  );
  to.filter = "none";
  g.save();
  g.globalAlpha = alpha;
  g.imageSmoothingQuality = "high";
  g.drawImage(small, 0, 0, W, H);
  g.restore();
}
