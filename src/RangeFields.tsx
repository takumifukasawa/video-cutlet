import { RangeField } from "./Inputs";
import { barOf, dragRange, type ItemRange } from "./itemRange";
import { total, ui } from "./model";
import { translate } from "./preferences";

/** 区間を、数値か再生位置で決める。key は、続けて行った変更をまとめるために使う。 */
export function RangeFields({
  range,
  labels: [start, end],
  onChange,
}: {
  range: ItemRange;
  labels: [string, string];
  onChange: (next: ItemRange, key: string) => void;
}) {
  const d = total();
  if (!d) return null;
  const { from, to } = barOf(range, d);
  const set = (edge: "left" | "right", t: number) =>
    onChange(
      dragRange(range, edge, t - (edge === "left" ? from : to), d),
      edge,
    );
  return (
    <>
      <RangeField
        label={start}
        min={0}
        step={0.01}
        value={from}
        onChange={(t) => set("left", t)}
      />
      <RangeField
        label={end}
        min={0}
        step={0.01}
        value={to}
        onChange={(t) => set("right", t)}
      />
      <div>
        <button onClick={() => set("left", ui.time)}>
          {translate("再生位置から", "From playhead")}
        </button>
        <button onClick={() => set("right", ui.time)}>
          {translate("再生位置まで", "To playhead")}
        </button>
        <button
          disabled={range.from === undefined && range.to === undefined}
          onClick={() => onChange({ from: undefined, to: undefined }, "")}
        >
          {translate("全体", "Whole video")}
        </button>
      </div>
    </>
  );
}
