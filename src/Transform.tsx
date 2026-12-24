import { useEffect, useRef, useState, type PointerEvent } from "react";
import { dragHistory } from "./history";
import { placeHandle, scaleCursor } from "./transformHandles";

export type TransformValue = { game: number[]; zoom: number; rotation: number };
type Tool = "move" | "scale" | "rotate";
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
  width,
  height,
  margin = [24, 24],
  labels,
}: {
  value: TransformValue;
  onChange: (next: TransformValue) => void;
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
  const { game, zoom, rotation } = value;
  const [x, y, w, h] = game;
  const cx = (x + w / 2) * width,
    cy = (y + h / 2) * height;
  const a = (w * width * zoom) / 2,
    b = (h * height * zoom) / 2;
  const angle = (rotation * Math.PI) / 180;
  function start(e: PointerEvent, tool: Tool) {
    if (e.button !== 0 || finish.current) return;
    e.preventDefault();
    setSelected(true);
    const el = root.current!,
      rect = el.getBoundingClientRect();
    const dx = e.clientX - rect.left - cx,
      dy = e.clientY - rect.top - cy;
    const initial = { game: [...game], zoom, rotation };
    const controller = new AbortController(),
      options = { signal: controller.signal };
    el.setPointerCapture(e.pointerId);
    dragHistory.onDragStart();
    function end(cancel: boolean) {
      controller.abort();
      finish.current = null;
      if (el.hasPointerCapture(e.pointerId))
        el.releasePointerCapture(e.pointerId);
      if (cancel) onChange(initial);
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
    el.addEventListener("lostpointercapture", () => end(false), options);
    el.addEventListener(
      "pointermove",
      (m) => {
        if (m.pointerId !== e.pointerId) return;
        const mx = m.clientX - e.clientX,
          my = m.clientY - e.clientY;
        const next = { ...initial };
        if (tool === "move") {
          next.game = [
            round(limit(x + mx / width, -1, 1)),
            round(limit(y + my / height, -1, 1)),
            w,
            h,
          ];
        } else if (tool === "scale") {
          next.zoom =
            Math.round(
              limit(
                (zoom * Math.hypot(dx + mx, dy + my)) /
                  Math.max(1, Math.hypot(dx, dy)),
                0.1,
                4,
              ) * 100,
            ) / 100;
        } else {
          const delta = Math.atan2(dy + my, dx + mx) - Math.atan2(dy, dx);
          next.rotation =
            ((Math.round(rotation + (delta * 180) / Math.PI) + 540) % 360) -
            180;
        }
        onChange(next);
      },
      options,
    );
  }
  function corner(i: number, j: number) {
    const [left, top] = placeHandle(
      [cx, cy],
      [
        cx + i * a * Math.cos(angle) - j * b * Math.sin(angle),
        cy + i * a * Math.sin(angle) + j * b * Math.cos(angle),
      ],
      [width, height],
      margin,
    );
    return { left, top };
  }
  function scaleHandle(i: number, j: number) {
    return (
      <span
        key={"scale" + i + j}
        className="scale"
        title={labels.scale}
        style={{
          ...corner(i, j),
          cursor: scaleCursor(
            rotation + (Math.atan2(j * b, i * a) * 180) / Math.PI,
          ),
        }}
        onPointerDown={(e) => start(e, "scale")}
      />
    );
  }
  // 回転は Photoshop と同じく角の外側で受ける。角ごとに外向きの曲線矢印を出す。
  function rotateHandle(i: number, j: number) {
    const turn = { "-1-1": 0, "1-1": 90, "11": 180, "-11": 270 }["" + i + j]!;
    const deg = turn + rotation;
    return (
      <span
        key={"rotate" + i + j}
        className="rotate"
        title={labels.rotate}
        style={{
          ...corner(i, j),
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
      {rotateHandle(-1, -1)}
      {rotateHandle(1, -1)}
      {rotateHandle(-1, 1)}
      {rotateHandle(1, 1)}
      {scaleHandle(-1, -1)}
      {scaleHandle(1, -1)}
      {scaleHandle(-1, 1)}
      {scaleHandle(1, 1)}
    </div>
  );
}
