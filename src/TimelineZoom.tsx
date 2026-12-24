import { useEffect, type RefObject } from "react";
import { Slider } from "./Inputs";
import { active, render, ui } from "./model";
import { translate } from "./preferences";
import { fitZoom, minZoom, zoomAt, zoomPosition } from "./timelineScale";
import { useViewWidth } from "./useScrollView";
import "./timeline.css";

export function TimelineZoom({
  scroll,
  gutter,
  duration,
}: {
  scroll: RefObject<HTMLDivElement | null>;
  gutter: number;
  duration: number;
}) {
  const width = useViewWidth(scroll, gutter),
    min = minZoom(duration, width);
  function set(zoom: number) {
    ui.zoom = zoom;
    render();
  }
  // 長い動画に合わせた倍率のまま短い動画へ切り替えると、クリップを掴めない幅になる。
  useEffect(() => {
    if (width && ui.zoom < min) set(min);
  }, [active().id]);
  return (
    <div className="timeline-zoom">
      <button
        disabled={!duration}
        title={translate(
          "タイムライン全体を表示幅に収める",
          "Fit the whole timeline in view",
        )}
        onClick={() => set(fitZoom(duration, width))}
      >
        {translate("全体表示", "Fit")}
      </button>
      <label>
        {translate("倍率", "Zoom")}
        <Slider
          min={0}
          max={1}
          step=".001"
          value={zoomPosition(ui.zoom, min)}
          aria-valuetext={
            +ui.zoom.toPrecision(3) + translate(" px/秒", " px/s")
          }
          onChange={(e) => set(zoomAt(+e.target.value, min))}
        />
      </label>
    </div>
  );
}
