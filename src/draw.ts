import {
  asset,
  fonts,
  type Item,
  type Visual,
  type Point,
  clamp,
} from "./model";
import { cloneTransform, type TransformValue } from "./layerGeometry";
import { drawBackdrop } from "./backdrop";
import { kept, type Crop } from "./crop";
import { inView, type View } from "./clipZoom";
import { followZoom, inside } from "./mosaicFollow";
import { drawShape, isPinned, shapeSize, TAP } from "./shapes";
import { wrap } from "./subtitles";
import { unit } from "./resize";
import { base } from "./storage";
const images = new Map<string, HTMLImageElement>();
function image(url: string) {
  if (!images.has(url)) {
    const im = new Image();
    im.src = url;
    images.set(url, im);
  }
  return images.get(url)!;
}
const hands = [1, 2].map((n) => image(base + "FingerTap" + n + ".png"));
const font = (i: Item, u = 1) => fonts[i.font].replace("@", String(i.size * u));
export async function prepare(v: Visual) {
  await Promise.all([
    ...hands.map((h) => h.decode()),
    ...v.items.map((i) =>
      i.asset
        ? image(asset(i.asset)).decode()
        : document.fonts.load(
            font(i),
            i.cues ? i.cues.map((c) => c.text).join("") : i.text,
          ),
    ),
  ]);
}
export function canvas(w: number, h: number) {
  const el = document.createElement("canvas");
  el.getContext("2d", { alpha: false });
  el.width = w;
  el.height = h;
  return el;
}
type Box = { id: string; x: number; y: number; w: number; h: number };
export type LayerFrame = {
  row?: string;
  source: CanvasImageSource;
  width: number;
  height: number;
  opacity: number;
  /** フェードによる濃さ。影にもかける。 */
  fade?: number;
  /** 寄っているときに見えている範囲。 */
  view?: View;
  crop?: Crop;
  /** 余白を映像のぼかしで埋める。 */
  backdrop?: boolean;
  transform: TransformValue;
  points: Point[];
  time: number;
};
/** 変形前の枠と、その中に収めた映像の位置。 */
function place(layer: LayerFrame, [W, H]: [number, number]) {
  const { game, rotation } = layer.transform,
    [x, y, w, h] = game.map((f, i) => f * (i % 2 ? H : W)),
    fit = Math.min(w / layer.width, h / layer.height),
    fw = layer.width * fit,
    fh = layer.height * fit;
  return {
    x,
    y,
    w,
    h,
    cx: x + w / 2,
    cy: y + h / 2,
    angle: (rotation * Math.PI) / 180,
    left: x + (w - fw) / 2,
    top: y + (h - fh) / 2,
    fw,
    fh,
  };
}
const sameTransform = (a: LayerFrame, b: LayerFrame) =>
  JSON.stringify([cloneTransform(a.transform), kept(a.crop)]) ===
  JSON.stringify([cloneTransform(b.transform), kept(b.crop)]);
/** 角丸・影・切り抜きはレイヤーごとにかける。below は奥にあるレイヤー。 */
function drawLayer(
  g: CanvasRenderingContext2D,
  layer: LayerFrame,
  v: Visual,
  size: [number, number],
  scale: number,
  below: LayerFrame[],
) {
  const { x, y, w, h, cx, cy, angle, left, top, fw, fh } = place(layer, size),
    { zoom } = layer.transform,
    u = unit(...size),
    alpha = layer.opacity * (layer.fade ?? 1),
    area = kept(layer.crop);
  if (layer.backdrop)
    drawBackdrop(
      g,
      layer.source,
      [layer.width, layer.height],
      layer.crop,
      size,
      alpha,
    );
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.scale(zoom, zoom);
  g.translate(-cx, -cy);
  const shape = new Path2D();
  if (layer.crop)
    shape.roundRect(
      left + area.x * fw,
      top + area.y * fh,
      area.w * fw,
      area.h * fh,
      v.radius * u,
    );
  else shape.roundRect(x, y, w, h, v.radius * u);
  // 同じ枠に重ねたレイヤーの影は 1 回だけ描く。
  if (v.shadow && !below.some((other) => sameTransform(layer, other))) {
    g.save();
    if (below.length) {
      // 奥の映像を黒く塗らないように、枠の外側だけに影を落とす。
      const outside = new Path2D();
      outside.rect(-1e5, -1e5, 2e5, 2e5);
      outside.addPath(shape);
      g.clip(outside, "evenodd");
      g.globalAlpha = layer.opacity;
    }
    g.globalAlpha *= layer.fade ?? 1;
    g.shadowColor = "#000a";
    g.shadowBlur = 40 * u * scale;
    g.shadowOffsetY = 16 * u * scale;
    g.fillStyle = "#000";
    g.fill(shape);
    g.restore();
  }
  g.clip(shape);
  g.globalAlpha = alpha;
  const { view } = layer;
  if (view) {
    // 枠に余白があっても、拡大した映像をはみ出させない。
    g.beginPath();
    g.rect(left, top, fw, fh);
    g.clip();
    const [x0, y0] = inView(view, 0, 0);
    g.drawImage(
      layer.source,
      left + x0 * fw,
      top + y0 * fh,
      fw * view.k,
      fh * view.k,
    );
  } else g.drawImage(layer.source, left, top, fw, fh);
  g.restore();
}
export function draw(
  out: HTMLCanvasElement,
  frames: LayerFrame[],
  v: Visual,
  t: number,
  scale = 1,
  placing = false,
  /** 行の ID を手前から並べたもの。無ければ、文字・画像・図形を映像の手前に描く。 */
  rows: string[] = [],
) {
  const g = out.getContext("2d")!,
    W = out.width / scale,
    H = out.height / scale,
    u = unit(W, H);
  g.save();
  g.scale(scale, scale);
  g.fillStyle = v.bg;
  g.fillRect(0, 0, W, H);
  const boxes: Box[] = [],
    placed = frames.map((f) => ({
      ...place(f, [W, H]),
      zoom: f.transform.zoom,
      view: f.view,
      crop: f.crop,
    }));
  /** 行の番号。大きいほど奥にある。 */
  const depth = (row: string | undefined, other: number) => {
      const n = rows.indexOf(row!);
      return n < 0 ? other : n;
    },
    behind = frames.map((f) => depth(f.row, Infinity));
  /** まだ描いていない映像のうち、一番奥のもの。 */
  let j = frames.length - 1;
  /** n より奥にある映像を描く。 */
  const drawBehind = (n: number) => {
    for (; j >= 0 && behind[j] > n; j--)
      drawLayer(g, frames[j], v, [W, H], scale, frames.slice(j + 1));
  };
  for (const i of v.items) {
    drawBehind(depth(i.row, -1));
    // 録画画面では、字幕の時刻が決まらないため出さない。
    if (i.cues && !i.text) continue;
    // モザイクは、動きで隠す範囲がずれたり消えたりしないようにする。
    const pinned = isPinned(i.shape),
      anim = pinned ? "なし" : i.anim;
    if (!i.visible || (!placing && anim === "点滅" && t % 1 >= 0.65)) continue;
    g.save();
    g.font = font(i, u);
    const size = i.size * u,
      lines = i.cues
        ? wrap(i.text, W * 0.92, (s) => g.measureText(s).width)
        : i.text.split("\n"),
      im = i.asset ? image(asset(i.asset)) : null;
    const width = im
        ? W * i.width
        : i.shape
          ? shapeSize(i.shape).w * u
          : Math.max(40 * u, ...lines.map((l) => g.measureText(l).width)),
      height = im
        ? (width * im.naturalHeight) / (im.naturalWidth || 1)
        : i.shape
          ? shapeSize(i.shape).h * u
          : lines.length * size * 1.2;
    const cx = i.x * W,
      cy = i.y * H;
    boxes.push({
      id: i.id,
      x: cx - width / 2,
      y: cy - height / 2,
      w: width,
      h: height,
    });
    if (!im && !i.shape && i.band) {
      g.globalAlpha = i.bandAlpha;
      g.fillStyle = i.bandColor;
      g.fillRect(0, cy - height / 2, W, height);
      g.globalAlpha = 1;
    }
    if (pinned) {
      const to = followZoom(placed.slice(j + 1), cx, cy);
      g.translate(to.x, to.y);
      g.scale(to.k, to.k);
    } else g.translate(cx, cy);
    if (!placing) {
      const p = (t % 1.2) / 1.2,
        s = 1 + 0.12 * Math.exp(-7 * p) * Math.sin(30 * p);
      if (anim === "ぽよん") g.scale(s, s);
      if (anim === "はねる")
        g.translate(
          0,
          -0.25 * height * Math.abs(Math.sin((Math.PI * t) / 0.9)),
        );
      if (anim === "ゆれる") g.rotate(0.07 * Math.sin(Math.PI * 1.6 * t));
    }
    if (im) {
      if (im.naturalWidth)
        g.drawImage(im, -width / 2, -height / 2, width, height);
    } else {
      if (i.shadow) {
        g.shadowColor = "#0009";
        g.shadowOffsetY = 6 * u * scale;
        g.shadowBlur = 10 * u * scale;
      }
      if (i.shape) {
        // 配置モードでは、位置が分かるように広がった輪を出す。
        const age = placing ? TAP / 2 : t - (i.from ?? 0);
        drawShape(g, i.shape, i, u, age);
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = i.strokeWidth * u;
      g.strokeStyle = i.stroke;
      g.fillStyle = i.fill;
      if (!i.shape)
        lines.forEach((l, j) => {
          const y = (j - (lines.length - 1) / 2) * size * 1.2;
          if (i.strokeWidth) g.strokeText(l, 0, y);
          g.fillText(l, 0, y);
        });
    }
    if (placing) {
      g.shadowColor = "transparent";
      g.setLineDash([12 * u, 9 * u]);
      g.lineWidth = 4 * u;
      g.strokeStyle = "#72ffe0";
      g.strokeRect(-width / 2, -height / 2, width, height);
    }
    g.restore();
  }
  drawBehind(-1);
  // 手は一番手前のレイヤーの操作を示し、そのレイヤーの変形に従う。
  const hand = v.hand,
    front = frames[0],
    points = front?.points ?? [],
    time = front?.time ?? t;
  let n = points.length - 1;
  while (n >= 0 && points[n].t > time) n--;
  const point = points[n];
  const seen = point && inView(front.view, point.x, point.y);
  // 寄って見えなくなった位置には、手を出さない。
  if (
    hand.show &&
    point &&
    !placing &&
    ((!front.view && !front.crop) || inside(front.crop, seen!))
  ) {
    const size = hand.size * u,
      { zoom } = front.transform,
      { cx, cy, angle, left, top, fw, fh } = place(front, [W, H]);
    function pos(p: Point) {
      const [x, y] = inView(front.view, p.x, p.y),
        dx = (left + x * fw - cx) * zoom,
        dy = (top + y * fh - cy) * zoom;
      return [
        cx + dx * Math.cos(angle) - dy * Math.sin(angle) + hand.dx * size,
        cy + dx * Math.sin(angle) + dy * Math.cos(angle) + hand.dy * size,
      ];
    }
    if (hand.ripple)
      for (let j = n; j >= 0 && time - points[j].t < 0.5; j--) {
        if (!points[j].down || points[j - 1]?.down) continue;
        const [a, b] = pos(points[j]),
          f = clamp((time - points[j].t) * 2);
        g.beginPath();
        g.arc(a, b, size * (0.1 + 0.5 * f), 0, 7);
        g.strokeStyle = "white";
        g.globalAlpha = 1 - f;
        g.lineWidth = 8 * u;
        g.stroke();
        g.globalAlpha = 1;
      }
    const [a, b] = pos(point),
      down = point.down,
      im = hands[+down],
      ih = (size * 138) / 140;
    if (im.naturalWidth)
      g.drawImage(
        im,
        a - size * (down ? 0.05 : 0.3),
        b - ih * (down ? 0.5 : 0.05),
        size,
        ih,
      );
  }
  g.restore();
  return boxes;
}
