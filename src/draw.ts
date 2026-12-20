import {
  asset,
  fonts,
  type Item,
  type Visual,
  type Point,
  clamp,
} from "./model";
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
const font = (i: Item) => fonts[i.font].replace("@", String(i.size));
export async function prepare(v: Visual) {
  await Promise.all([
    ...hands.map((h) => h.decode()),
    ...v.items.map((i) =>
      i.asset
        ? image(asset(i.asset)).decode()
        : document.fonts.load(font(i), i.text),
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
export function draw(
  out: HTMLCanvasElement,
  source: CanvasImageSource,
  sw: number,
  sh: number,
  v: Visual,
  t: number,
  points: Point[],
  scale = 1,
  placing = false,
) {
  const g = out.getContext("2d")!,
    W = out.width / scale,
    H = out.height / scale;
  g.save();
  g.scale(scale, scale);
  g.fillStyle = v.bg;
  g.fillRect(0, 0, W, H);
  const [x, y, w, h] = v.game.map((f, i) => f * (i % 2 ? H : W));
  g.save();
  const cx = x + w / 2,
    cy = y + h / 2,
    angle = (v.rotation * Math.PI) / 180;
  g.translate(cx, cy);
  g.rotate(angle);
  g.scale(v.zoom, v.zoom);
  g.translate(-cx, -cy);
  g.beginPath();
  g.roundRect(x, y, w, h, v.radius);
  if (v.shadow) {
    g.shadowColor = "#000a";
    g.shadowBlur = 40 * scale;
    g.shadowOffsetY = 16 * scale;
    g.fillStyle = "#000";
    g.fill();
    g.shadowColor = "transparent";
  }
  g.clip();
  g.fillStyle = "black";
  g.fillRect(x, y, w, h);
  const fit = Math.min(w / sw, h / sh),
    fw = sw * fit,
    fh = sh * fit,
    left = x + (w - fw) / 2,
    top = y + (h - fh) / 2;
  g.drawImage(source, left, top, fw, fh);
  g.restore();
  const boxes: Box[] = [];
  for (const i of v.items) {
    if (!i.visible || (!placing && i.anim === "点滅" && t % 1 >= 0.65))
      continue;
    g.save();
    g.font = font(i);
    const lines = i.text.split("\n"),
      im = i.asset ? image(asset(i.asset)) : null;
    const width = im
        ? W * i.width
        : Math.max(40, ...lines.map((l) => g.measureText(l).width)),
      height = im
        ? (width * im.naturalHeight) / (im.naturalWidth || 1)
        : lines.length * i.size * 1.2;
    const cx = i.x * W,
      cy = i.y * H;
    boxes.push({
      id: i.id,
      x: cx - width / 2,
      y: cy - height / 2,
      w: width,
      h: height,
    });
    if (!im && i.band) {
      g.globalAlpha = i.bandAlpha;
      g.fillStyle = i.bandColor;
      g.fillRect(0, cy - height / 2, W, height);
      g.globalAlpha = 1;
    }
    g.translate(cx, cy);
    if (!placing) {
      const p = (t % 1.2) / 1.2,
        s = 1 + 0.12 * Math.exp(-7 * p) * Math.sin(30 * p);
      if (i.anim === "ぽよん") g.scale(s, s);
      if (i.anim === "はねる")
        g.translate(
          0,
          -0.25 * height * Math.abs(Math.sin((Math.PI * t) / 0.9)),
        );
      if (i.anim === "ゆれる") g.rotate(0.07 * Math.sin(Math.PI * 1.6 * t));
    }
    if (im) {
      if (im.naturalWidth)
        g.drawImage(im, -width / 2, -height / 2, width, height);
    } else {
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = i.strokeWidth;
      g.strokeStyle = i.stroke;
      g.fillStyle = i.fill;
      if (i.shadow) {
        g.shadowColor = "#0009";
        g.shadowOffsetY = 6 * scale;
        g.shadowBlur = 10 * scale;
      }
      lines.forEach((l, j) => {
        const y = (j - (lines.length - 1) / 2) * i.size * 1.2;
        if (i.strokeWidth) g.strokeText(l, 0, y);
        g.fillText(l, 0, y);
      });
    }
    if (placing) {
      g.setLineDash([12, 9]);
      g.lineWidth = 4;
      g.strokeStyle = "#72ffe0";
      g.strokeRect(-width / 2, -height / 2, width, height);
    }
    g.restore();
  }
  const hand = v.hand;
  let n = points.length - 1;
  while (n >= 0 && points[n].t > t) n--;
  const point = points[n];
  if (hand.show && point && !placing) {
    const size = hand.size;
    function pos(p: Point) {
      const dx = (left + p.x * fw - cx) * v.zoom,
        dy = (top + p.y * fh - cy) * v.zoom;
      return [
        cx + dx * Math.cos(angle) - dy * Math.sin(angle) + hand.dx * size,
        cy + dx * Math.sin(angle) + dy * Math.cos(angle) + hand.dy * size,
      ];
    }
    if (hand.ripple)
      for (let j = n; j >= 0 && t - points[j].t < 0.5; j--) {
        if (!points[j].down || points[j - 1]?.down) continue;
        const [a, b] = pos(points[j]),
          f = clamp((t - points[j].t) * 2);
        g.beginPath();
        g.arc(a, b, size * (0.1 + 0.5 * f), 0, 7);
        g.strokeStyle = "white";
        g.globalAlpha = 1 - f;
        g.lineWidth = 8;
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
