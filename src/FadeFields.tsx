import { clipFades } from "./clipFades";
import { RangeField } from "./Inputs";
import { change, length, type Clip } from "./model";
import { translate } from "./preferences";
import "./clipFades.css";

/** 映像と音声に付けるフェードの長さ。 */
export function FadeFields({ c }: { c: Clip }) {
  const row = (key: "fadeIn" | "fadeOut", label: string) => (
    <RangeField
      label={label}
      min={0}
      max={length(c)}
      step={0.05}
      value={c[key] ?? 0}
      onChange={(n) => change(() => (c[key] = n || undefined), c.id + key)}
    />
  );
  return (
    <>
      {row("fadeIn", translate("フェードイン（秒）", "Fade in (s)"))}
      {row("fadeOut", translate("フェードアウト（秒）", "Fade out (s)"))}
    </>
  );
}
/** タイムラインのクリップに重ねる、フェードの範囲。 */
export function FadeMarks({ c, zoom }: { c: Clip; zoom: number }) {
  const fade = clipFades(c);
  return (
    <>
      {!!fade.in && <s className="fade in" style={{ width: fade.in * zoom }} />}
      {!!fade.out && (
        <s className="fade out" style={{ width: fade.out * zoom }} />
      )}
    </>
  );
}
