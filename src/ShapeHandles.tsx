import type { PointerEvent } from "react";
import { change, clamp, uid, type Item } from "./model";
import { trackDrag } from "./shiftDrag";
import { isLine } from "./shapes";
import { unit } from "./resize";
import "./shapeHandles.css";

/** 大きさの下限と上限。数値欄に合わせる。 */
const range = { rect: [10, 3000], tap: [40, 600] };

/** 配置モードで選んだ図形の大きさを、角のドラッグで変える。中心は動かさない。 */
export function ShapeHandles({
  i,
  size: [w, h],
  scale,
  label,
}: {
  i: Item;
  size: [number, number];
  scale: number;
  label: string;
}) {
  const s = i.shape!,
    line = isLine(s),
    tap = s.kind === "tap",
    // 図形の寸法を、表示の px に直す倍率。
    k = unit(w, h) * scale,
    height = tap ? s.w : line ? 0 : s.h,
    corners = line
      ? [-1, 1].map((x) => [x, 0])
      : [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ];
  function drag(e: PointerEvent<HTMLElement>, [sx, sy]: number[]) {
    e.stopPropagation();
    const el = e.currentTarget,
      key = uid(),
      controller = new AbortController(),
      { signal } = controller,
      angle = tap ? 0 : (s.angle * Math.PI) / 180,
      cos = Math.cos(angle),
      sin = Math.sin(angle),
      start = { w: s.w, h: height },
      [low, high] = tap ? range.tap : range.rect,
      fit = (n: number) => Math.round(clamp(n, low, high));
    el.setPointerCapture(e.pointerId);
    trackDrag(
      el,
      e,
      (dx, dy, shift) => {
        // 掴んだ角の位置を、図形の傾きに沿った向きで求める。
        const x = (sx * start.w) / 2 + (dx * cos + dy * sin) / k,
          y = (sy * start.h) / 2 + (dy * cos - dx * sin) / k;
        change(() => {
          if (line) {
            const turn = angle + Math.atan2(y * sx, x * sx),
              deg = (turn * 180) / Math.PI,
              // Shift で 15° 刻みにする。
              snapped = shift ? Math.round(deg / 15) * 15 : Math.round(deg);
            s.w = fit(2 * Math.hypot(x, y));
            s.angle = ((((snapped + 180) % 360) + 360) % 360) - 180;
          } else if (tap) s.w = fit(2 * Math.max(x * sx, y * sy));
          else if (shift) {
            // Shift で縦横比を保つ。
            const f = clamp(
              Math.max((2 * x * sx) / start.w, (2 * y * sy) / start.h),
              low / Math.min(start.w, start.h),
              high / Math.max(start.w, start.h),
            );
            s.w = fit(start.w * f);
            s.h = fit(start.h * f);
          } else {
            s.w = fit(2 * x * sx);
            s.h = fit(2 * y * sy);
          }
        }, key);
      },
      signal,
    );
    el.addEventListener("lostpointercapture", () => controller.abort(), {
      signal,
    });
  }
  return (
    <div
      className="shape-handles"
      style={{
        left: i.x * w * scale,
        top: i.y * h * scale,
        rotate: (tap ? 0 : s.angle) + "deg",
      }}
    >
      {corners.map((c) => (
        <i
          key={c.join()}
          title={label}
          style={{
            left: (c[0] * s.w * k) / 2,
            top: (c[1] * height * k) / 2,
          }}
          onPointerDown={(e) => drag(e, c)}
        />
      ))}
    </div>
  );
}
