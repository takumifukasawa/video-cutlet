import { field } from "./Controls";
import { cloneTransform, type TransformValue } from "./layerGeometry";
import { change } from "./model";
import { translate } from "./preferences";

/** 変形の数値欄。録画画面とクリップで共用する。full は「全面」を押したときの値。 */
export function TransformFields({
  value: v,
  full,
  cover,
}: {
  value: TransformValue;
  full: TransformValue;
  /** 「埋める」を押したときの値。無ければボタンを出さない。 */
  cover?: TransformValue;
}) {
  const f = field(v),
    r = field(v.game);
  const preset = (to: TransformValue, name: string, title: string) => (
    <button
      title={title}
      className={
        Math.abs(v.zoom - to.zoom) < 1e-6 &&
        v.rotation === to.rotation &&
        to.game.every((n, i) => Math.abs(v.game[i] - n) < 1e-6)
          ? "on"
          : ""
      }
      onClick={() => change(() => Object.assign(v, cloneTransform(to)))}
    >
      {name}
    </button>
  );
  return (
    <>
      <div>
        {preset(
          full,
          translate("全面", "Fit"),
          translate("映像の全体を画面に収める", "Show the whole video"),
        )}
        {cover &&
          preset(
            cover,
            translate("埋める", "Cover"),
            translate(
              "余白が出ない大きさにする。はみ出した部分は切れる",
              "Fill the canvas. Parts outside it are cut off",
            ),
          )}
      </div>
      {r.range(0, translate("横", "X"), -1)}
      {r.range(1, translate("縦", "Y"), -1)}
      {f.range("zoom", translate("倍率", "Zoom"), 0.1, 4)}
      {f.range(
        "rotation",
        translate("回転 (°)", "Rotation (°)"),
        -180,
        180,
        1,
        false,
      )}
      {r.range(2, translate("幅", "Width"), 0.2)}
      {r.range(3, translate("高さ", "Height"), 0.2)}
    </>
  );
}
