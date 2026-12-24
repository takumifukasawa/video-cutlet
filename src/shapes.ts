/** 図形の種類と大きさ。寸法は文字と同じく、画面の短い辺を 1600 としたときの px。 */
export type Shape = {
  kind: "rect" | "ellipse" | "line" | "arrow" | "mosaic";
  /** 線と矢印では長さ。 */
  w: number;
  /** 線と矢印では太さ。 */
  h: number;
  round: number;
  alpha: number;
  /** 傾き（度）。 */
  angle: number;
  /** モザイクの 1 マスの大きさ。 */
  block: number;
};
export const newShape = (kind: Shape["kind"] = "rect"): Shape => ({
  kind,
  w: 600,
  h: kind === "arrow" || kind === "line" ? 24 : 300,
  round: 0,
  alpha: 1,
  angle: 0,
  block: 48,
});
export const isLine = ({ kind }: Shape) => kind === "line" || kind === "arrow";

/** 矢印の頭の、太さに対する長さと幅。 */
const HEAD = { length: 4, width: 4 };
/** 傾きを含めて、図形を囲む大きさ。 */
export function shapeSize(s: Shape) {
  const h = s.kind === "arrow" ? s.h * HEAD.width : s.h,
    a = (s.angle * Math.PI) / 180,
    cos = Math.abs(Math.cos(a)),
    sin = Math.abs(Math.sin(a));
  return { w: s.w * cos + h * sin, h: s.w * sin + h * cos };
}

function outline(s: Shape, u: number) {
  const w = s.w * u,
    h = s.h * u,
    path = new Path2D();
  if (s.kind === "ellipse") path.ellipse(0, 0, w / 2, h / 2, 0, 0, 7);
  else if (s.kind === "line") path.roundRect(-w / 2, -h / 2, w, h, h / 2);
  else if (s.kind === "arrow") {
    // 短い矢印では、頭を長さに収める。
    const head = Math.min(h * HEAD.length, w),
      neck = w / 2 - head,
      side = (h * HEAD.width) / 2;
    path.moveTo(-w / 2, -h / 2);
    path.lineTo(neck, -h / 2);
    path.lineTo(neck, -side);
    path.lineTo(w / 2, 0);
    path.lineTo(neck, side);
    path.lineTo(neck, h / 2);
    path.lineTo(-w / 2, h / 2);
    path.closePath();
  } else path.roundRect(-w / 2, -h / 2, w, h, s.round * u);
  return path;
}

let small: HTMLCanvasElement | undefined;
/** すでに描いた絵のうち、図形の内側を粗いマスに置き換える。 */
function drawMosaic(g: CanvasRenderingContext2D, s: Shape, u: number) {
  const { a, b, e, f } = g.getTransform(),
    scale = Math.hypot(a, b),
    size = shapeSize(s),
    out = g.canvas,
    [halfW, halfH] = [size.w, size.h].map((n) => (n * u * scale) / 2),
    // 画面の外を含めると、端のマスが透けて元の絵が見える。
    left = Math.max(0, Math.floor(e - halfW)),
    top = Math.max(0, Math.floor(f - halfH)),
    w = Math.min(out.width, Math.ceil(e + halfW)) - left,
    h = Math.min(out.height, Math.ceil(f + halfH)) - top;
  if (w <= 0 || h <= 0) return;
  const block = Math.max(2, s.block * u * scale),
    cols = Math.max(1, Math.round(w / block)),
    rows = Math.max(1, Math.round(h / block));
  // 一度に縮めると一部の点しか拾われず、動画でちらつく。半分ずつ縮めて平均を取る。
  let k = 2 ** Math.floor(Math.log2(block));
  small ??= document.createElement("canvas");
  if (small.width !== cols * k || small.height !== rows * k) {
    small.width = cols * k;
    small.height = rows * k;
  }
  const to = small.getContext("2d", { alpha: false })!;
  to.drawImage(out, left, top, w, h, 0, 0, cols * k, rows * k);
  for (; k > 1; k /= 2) {
    const [x, y] = [cols * k, rows * k];
    to.drawImage(small, 0, 0, x, y, 0, 0, x / 2, y / 2);
  }
  g.save();
  g.rotate((s.angle * Math.PI) / 180);
  g.clip(outline(s, u));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.shadowColor = "transparent";
  g.imageSmoothingEnabled = false;
  g.drawImage(small, 0, 0, cols, rows, left, top, w, h);
  g.restore();
}
/** 中心を原点として描く。u は寸法を画面の px に直す倍率。 */
export function drawShape(
  g: CanvasRenderingContext2D,
  s: Shape,
  {
    fill,
    stroke,
    strokeWidth,
  }: Record<"fill" | "stroke", string> & {
    strokeWidth: number;
  },
  u: number,
) {
  if (s.kind === "mosaic") return drawMosaic(g, s, u);
  const path = outline(s, u);
  g.save();
  g.rotate((s.angle * Math.PI) / 180);
  g.globalAlpha = s.alpha;
  g.fillStyle = fill;
  g.fill(path);
  g.shadowColor = "transparent";
  if (strokeWidth) {
    g.lineWidth = strokeWidth * u;
    g.strokeStyle = stroke;
    g.stroke(path);
  }
  g.restore();
}
