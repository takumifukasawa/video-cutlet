import { barOf } from "./itemRange";
import { change, project, total } from "./model";
import { translate } from "./preferences";
import { RangeFields } from "./RangeFields";
import "./exportRange.css";

/** 書き出す範囲。指定が無ければ全体。 */
export const ExportRangeFields = () => (
  <RangeFields
    range={project().range ?? {}}
    labels={[
      translate("書き出しの開始（秒）", "Export from (s)"),
      translate("書き出しの終了（秒）", "Export until (s)"),
    ]}
    onChange={(next, key) =>
      change(
        () =>
          (project().range =
            next.from === undefined && next.to === undefined
              ? undefined
              : next),
        key && "export-" + key,
      )
    }
  />
);
/** タイムラインで、書き出さない部分を暗くする。 */
export function ExportRangeMarks({
  gutter,
  zoom,
}: {
  gutter: number;
  zoom: number;
}) {
  const { range } = project(),
    d = total();
  if (!range || !d) return null;
  const { from, to } = barOf(range, d);
  return (
    <>
      <s
        className="unexported"
        style={{ left: gutter, width: Math.min(from, d) * zoom }}
      />
      <s
        className="unexported"
        style={{ left: gutter + to * zoom, width: Math.max(0, d - to) * zoom }}
      />
    </>
  );
}
