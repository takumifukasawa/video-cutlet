import { memo } from "react";
import { ticks } from "./timelineScale";
import { useVisibleRange } from "./useScrollView";

/** 見えている範囲の目盛りだけを置く。 */
export const Ruler = memo(function Ruler({
  label,
  duration,
  zoom,
  gutter,
}: {
  label: string;
  duration: number;
  zoom: number;
  gutter: number;
}) {
  const [ref, range] = useVisibleRange<HTMLDivElement>(gutter);
  return (
    <div ref={ref} className="ruler">
      <div className="layer-label">{label}</div>
      {ticks(duration, zoom, range).map((t) => (
        <small key={t} style={{ left: gutter + t * zoom }}>
          {t}s
        </small>
      ))}
    </div>
  );
});
