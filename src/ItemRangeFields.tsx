import { RangeField } from "./Inputs";
import { barOf, dragRange } from "./itemRange";
import { change, total, ui, type Item } from "./model";
import { translate } from "./preferences";

/** 表示する区間を、数値か再生位置で決める。 */
export function ItemRangeFields({ i }: { i: Item }) {
  const d = total();
  if (!d) return null;
  const { from, to } = barOf(i, d);
  const set = (edge: "left" | "right", t: number) =>
    change(
      () =>
        Object.assign(
          i,
          dragRange(i, edge, t - (edge === "left" ? from : to), d),
        ),
      i.id + edge,
    );
  return (
    <>
      <RangeField
        label={translate("表示の開始（秒）", "Show from (s)")}
        min={0}
        step={0.01}
        value={from}
        onChange={(t) => set("left", t)}
      />
      <RangeField
        label={translate("表示の終了（秒）", "Show until (s)")}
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
          disabled={i.from === undefined && i.to === undefined}
          onClick={() =>
            change(() => Object.assign(i, { from: undefined, to: undefined }))
          }
        >
          {translate("全体", "Whole video")}
        </button>
      </div>
    </>
  );
}
