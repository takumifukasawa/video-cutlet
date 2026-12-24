import { memo, useMemo, useSyncExternalStore } from "react";
import type { Take } from "./model";
import { useVisibleRange } from "./useScrollView";
import { shape } from "./wavePeaks";
import { onWave, waveOf } from "./waveformData";

/** クリップの枠線の太さ。中の要素の位置は枠線の内側から数える。 */
const BORDER = 2;
type Props = {
  take: Take;
  at: number;
  start: number;
  end: number;
  speed: number;
  zoom: number;
  gutter: number;
};
export const Waveform = memo(function Waveform({
  take,
  at,
  start,
  end,
  speed,
  zoom,
  gutter,
}: Props) {
  const [ref, { from, to }] = useVisibleRange<SVGSVGElement>(gutter),
    wave = waveOf(take),
    version = useSyncExternalStore(onWave, () => wave.version);
  const drawn = useMemo(
    () =>
      shape(
        wave.peaks,
        { start, end, speed },
        zoom,
        from - at * zoom,
        to - at * zoom,
      ),
    [wave, version, at, start, end, speed, zoom, from, to],
  );
  const width = drawn?.width ?? 0;
  return (
    <svg
      ref={ref}
      className="waveform"
      aria-hidden="true"
      viewBox={`0 0 ${width || 1} 1`}
      preserveAspectRatio="none"
      style={{ left: (drawn?.left ?? 0) - BORDER, width }}
    >
      {version > 0 && <path d={drawn?.path} />}
    </svg>
  );
});
