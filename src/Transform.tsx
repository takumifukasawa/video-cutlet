import { useEffect, useRef, useState, type PointerEvent } from "react";
import { dragHistory } from "./history";
import { trackDrag } from "./shiftDrag";
import { SnapGuides } from "./SnapGuides";
import {
  extent,
  noLines,
  screenLines,
  snapMove,
  snapRotation,
  snapZoom,
  type Lines,
} from "./transformSnap";
import { frameOf, type TransformValue } from "./layerGeometry";
import { placeHandles, scaleCursor } from "./transformHandles";

export type { TransformValue };
type Target = {
  value: TransformValue;
  onChange: (next: TransformValue) => void;
  /** 画面のほかに、移動のスナップの相手にする線（px）。 */
  lines?: Lines;
  /** 押したときに呼ぶ。 */
  onStart?: () => void;
};
// 押してからこの距離（px）までは、移動ではなくクリックとして扱う。
const CLICK = 3;
type Tool = "move" | "scale" | "rotate";
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];
const limit = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
const round = (v: number) => Math.round(v * 10000) / 10000;
// 左上の角を原点にした、角の外側を回る両矢印。他の角では回して使う。
// 弧は 185°〜265°。矢じりの軸は先端の接線ではなく、先端から 4.5px 手前の弧上の点と先端を結ぶ向きに合わせる
// （接線に合わせると、曲がって入ってくる棒より外へ回って見える）。
const ROTATE_ARROW =
  "M-14.9 -1.3A15 15 0 0 1 -1.3 -14.9M-17.3 -6.5L-14.9 -1.3L-10.5 -4.9M-4.9 -10.5L-1.3 -14.9L-6.5 -17.3";
const cursors = new Map<number, string>();
function rotateCursor(deg: number) {
  const key = Math.round(deg) % 360;
  let cursor = cursors.get(key);
  if (!cursor) {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="-22 -22 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
      '<g transform="rotate(' +
      key +
      ' -8 -8)">' +
      '<path d="' +
      ROTATE_ARROW +
      '" stroke="black" stroke-width="4"/>' +
      '<path d="' +
      ROTATE_ARROW +
      '" stroke="white" stroke-width="1.8"/>' +
      "</g></svg>";
    cursor =
      'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") 12 12, grab';
    cursors.set(key, cursor);
  }
  return cursor;
}

export function Transform({
  value,
  onChange,
  lines,
  onStart,
  pick,
  width,
  height,
  margin = [24, 24],
  labels,
}: Target & {
  /** 押した位置（px）にある、一番手前の動かせるもの。 */
  pick?: (point: [number, number]) => Target | undefined;
  width: number;
  height: number;
  /** 画面の左右と上下に見えている余白（px）。 */
  margin?: [number, number];
  labels: Record<Tool, string>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const finish = useRef<((cancel: boolean) => void) | null>(null);
  useEffect(() => () => finish.current?.(false), []);
  // 枠かハンドルを押すと選択状態になり、それ以外の場所を押すまで枠を出し続ける。
  const [selected, setSelected] = useState(false);
  const [guides, setGuides] = useState(noLines);
  useEffect(() => {
    if (!selected) return;
    const off = (e: globalThis.PointerEvent) => {
      const el = root.current;
      if (!el || e.target === el || !el.contains(e.target as Node))
        setSelected(false);
    };
    window.addEventListener("pointerdown", off, true);
    return () => window.removeEventListener("pointerdown", off, true);
  }, [selected]);
  const { rotation } = value;
  const { cx, cy, a, b } = frameOf(value, [width, height]);
  const angle = (rotation * Math.PI) / 180;
  function point(e: PointerEvent): [number, number] {
    const rect = root.current!.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }
  function start(
    e: PointerEvent,
    tool: Tool,
    target: Target = { value, onChange, lines, onStart },
  ) {
    if (e.button !== 0 || finish.current) return;
    e.preventDefault();
    setSelected(true);
    target.onStart?.();
    const { value: from, onChange: update } = target,
      { game, zoom, rotation } = from,
      [, , w, h] = game,
      { cx, cy, a, b } = frameOf(from, [width, height]);
    const pressed = point(e),
      screen = screenLines([width, height]),
      snaps = {
        x: [...screen.x, ...(target.lines?.x ?? [])],
        y: [...screen.y, ...(target.lines?.y ?? [])],
      };
    let moved = false;
    const el = root.current!;
    const dx = pressed[0] - cx,
      dy = pressed[1] - cy;
    const initial = { game: [...game], zoom, rotation };
    const controller = new AbortController(),
      options = { signal: controller.signal };
    el.setPointerCapture(e.pointerId);
    dragHistory.onDragStart();
    function end(cancel: boolean) {
      controller.abort();
      finish.current = null;
      setGuides(noLines);
      if (el.hasPointerCapture(e.pointerId))
        el.releasePointerCapture(e.pointerId);
      if (cancel) update(initial);
      dragHistory.onDragEnd(cancel ? "cancel" : "commit");
    }
    finish.current = end;
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") end(true);
      },
      options,
    );
    el.addEventListener("pointercancel", () => end(true), options);
    el.addEventListener(
      "lostpointercapture",
      () => {
        end(false);
        if (tool === "move" && !moved) pick?.(pressed)?.onStart?.();
      },
      options,
    );
    trackDrag(
      el,
      e,
      (mx, my, shift) => {
        if (tool === "move" && !moved && Math.hypot(mx, my) < CLICK) return;
        moved = true;
        const next = { ...initial };
        let lines = noLines;
        if (tool === "move") {
          let center: [number, number] = [cx + mx, cy + my];
          if (shift)
            ({ center, guides: lines } = snapMove(
              center,
              extent(a, b, rotation),
              snaps,
            ));
          next.game = [
            round(limit(center[0] / width - w / 2, -1, 1)),
            round(limit(center[1] / height - h / 2, -1, 1)),
            w,
            h,
          ];
        } else if (tool === "scale") {
          const free = limit(
            (zoom * Math.hypot(dx + mx, dy + my)) /
              Math.max(1, Math.hypot(dx, dy)),
            0.1,
            4,
          );
          next.zoom = Math.round(free * 100) / 100;
          if (shift) {
            const snapped = snapZoom(
              free,
              [cx, cy],
              extent(a / zoom, b / zoom, rotation),
              [width, height],
              Math.hypot(a, b) / zoom,
            );
            // 合ったときは 1% に丸めない。丸めると端が画面の端からずれる。
            if (snapped.zoom !== free) next.zoom = round(snapped.zoom);
            lines = snapped.guides;
          }
        } else {
          const delta = Math.atan2(dy + my, dx + mx) - Math.atan2(dy, dx);
          const free = rotation + (delta * 180) / Math.PI;
          next.rotation = shift
            ? snapRotation(free)
            : ((Math.round(free) + 540) % 360) - 180;
        }
        setGuides(lines);
        update(next);
      },
      controller.signal,
    );
  }
  const handles = placeHandles(
    [cx, cy],
    CORNERS.map(([i, j]) => [
      cx + i * a * Math.cos(angle) - j * b * Math.sin(angle),
      cy + i * a * Math.sin(angle) + j * b * Math.cos(angle),
    ]),
    [width, height],
    margin,
  );
  function scaleHandle([i, j]: number[], n: number) {
    return (
      <span
        key={"scale" + i + j}
        className="scale"
        title={labels.scale}
        style={{
          left: handles[n][0],
          top: handles[n][1],
          cursor: scaleCursor(
            rotation + (Math.atan2(j * b, i * a) * 180) / Math.PI,
          ),
        }}
        onPointerDown={(e) => start(e, "scale")}
      />
    );
  }
  // 回転は Photoshop と同じく角の外側で受ける。角ごとに外向きの曲線矢印を出す。
  function rotateHandle([i, j]: number[], n: number) {
    const turn = { "-1-1": 0, "1-1": 90, "11": 180, "-11": 270 }["" + i + j]!;
    const deg = turn + rotation;
    return (
      <span
        key={"rotate" + i + j}
        className="rotate"
        title={labels.rotate}
        style={{
          left: handles[n][0],
          top: handles[n][1],
          transform: "translate(-50%, -50%) rotate(" + deg + "deg)",
          cursor: rotateCursor(deg),
        }}
        onPointerDown={(e) => start(e, "rotate")}
      >
        <svg
          aria-hidden="true"
          width="48"
          height="48"
          viewBox="-24 -24 48 48"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={ROTATE_ARROW} />
        </svg>
      </span>
    );
  }
  return (
    <div
      className={"video-transform" + (selected ? " selected" : "")}
      ref={root}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        const target = pick?.(point(e));
        if (target) start(e, "move", target);
      }}
      style={{ "--angle": rotation + "deg" } as React.CSSProperties}
    >
      <div
        className="video-frame"
        title={labels.move}
        style={{
          left: cx - a,
          top: cy - b,
          width: a * 2,
          height: b * 2,
          transform: "rotate(" + rotation + "deg)",
        }}
        onPointerDown={(e) => start(e, "move")}
      >
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 17 17">
          <circle cx="8.5" cy="8.5" r="4" />
          <path d="M8.5 1v5m0 5v5M1 8.5h5m5 0h5" />
        </svg>
      </div>
      <SnapGuides lines={guides} />
      {CORNERS.map(rotateHandle)}
      {CORNERS.map(scaleHandle)}
    </div>
  );
}
