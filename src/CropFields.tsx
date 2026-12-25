import { MOST, noCrop, placeKept, toKept, type Crop } from "./crop";
import { field, Panel } from "./Controls";
import { RangeField } from "./Inputs";
import { change, clamp, fitTake, frameSize, take, type Clip } from "./model";
import { translate } from "./preferences";
import { TransformFields } from "./TransformFields";

const opposite = {
  left: "right",
  right: "left",
  top: "bottom",
  bottom: "top",
} as const;

/** クリップの位置と大きさ、切り取り、余白のぼかし。 */
export function ClipTransformFields({ c }: { c: Clip }) {
  const size = frameSize() as [number, number],
    full = fitTake(take(c.take)),
    cover = placeKept(full, c.crop, size, true);
  const side = (key: keyof Crop, label: string) => (
    <RangeField
      label={label}
      value={(c.crop?.[key] ?? 0) * 100}
      min={0}
      max={MOST * 100}
      step={1}
      unit="%"
      onChange={(v) =>
        change(() => {
          // 切り取る範囲は映像に対する比率なので、枠の余白を先に除く。
          if (!c.crop)
            c.transform.game = fitTake(take(c.take), c.transform.game);
          const next = { ...(c.crop ?? noCrop()) };
          next[key] = clamp(v / 100, 0, MOST - next[opposite[key]]);
          c.crop = Object.values(next).some(Boolean) ? next : undefined;
        }, "crop-" + key)
      }
    />
  );
  return (
    <>
      <Panel title={translate("変形", "Transform")}>
        <TransformFields
          value={c.transform}
          full={placeKept(full, c.crop, size, false)}
          cover={cover}
        />
        {field(c).check(
          "backdrop",
          translate("余白を映像のぼかしで埋める", "Fill margins with blur"),
        )}
      </Panel>
      <Panel title={translate("切り取り", "Crop")}>
        {side("left", translate("左を切る", "Crop left"))}
        {side("right", translate("右を切る", "Crop right"))}
        {side("top", translate("上を切る", "Crop top"))}
        {side("bottom", translate("下を切る", "Crop bottom"))}
      </Panel>
    </>
  );
}
/** 変形枠に渡す、切り取った後の枠。 */
export const frameValue = (c: Clip) =>
  toKept(c.transform, c.crop, frameSize() as [number, number]);
