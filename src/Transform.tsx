import { useEffect, useRef, type PointerEvent } from "react";
import { dragHistory } from "./history";

export type TransformValue = { game: number[]; zoom: number; rotation: number };
type Tool = "move" | "scale" | "rotate";
const limit = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
const round = (v: number) => Math.round(v * 10000) / 10000;

export function Transform({
  value,
  onChange,
  width,
  height,
  labels,
}: {
  value: TransformValue;
  onChange: (next: TransformValue) => void;
  width: number;
  height: number;
  labels: Record<Tool, string>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const finish = useRef<((cancel: boolean) => void) | null>(null);
  useEffect(() => () => finish.current?.(false), []);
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
  function handle(i: number, j: number, tool: "scale" | "rotate") {
    const inset = tool === "rotate" ? 14 : 5;
    const left = cx + i * a * Math.cos(angle) - j * b * Math.sin(angle);
    const top = cy + i * a * Math.sin(angle) + j * b * Math.cos(angle);
    return (
      <span
        key={i + ":" + j}
        className={tool}
        title={labels[tool]}
        style={{
          left: limit(left, inset, width - inset),
          top: limit(top, inset, height - inset),
          cursor:
            tool === "rotate"
              ? "grab"
              : i === j
                ? "nwse-resize"
                : "nesw-resize",
        }}
        onPointerDown={(e) => start(e, tool)}
      >
        {tool === "rotate" && (
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 18 18"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 7a6.2 6.2 0 1 0 0 4M15 2.5V7h-4.5" />
          </svg>
        )}
      </span>
    );
  }
  return (
    <div
      className="video-transform"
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
      {handle(-1, -1, "scale")}
      {handle(1, -1, "scale")}
      {handle(-1, 1, "scale")}
      {handle(1, 1, "scale")}
      {handle(0, -1, "rotate")}
    </div>
  );
}
