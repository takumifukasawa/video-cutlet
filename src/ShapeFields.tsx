import { field } from "./Controls";
import { db, item, ui, type Item } from "./model";
import { translate } from "./preferences";
import { isLine, newShape, type Shape } from "./shapes";

/** 図形・矢印・モザイクを足すボタン。 */
export function ShapeButtons({ append }: { append: (i: Item) => void }) {
  const add = (kind: Shape["kind"], name: string, more?: Partial<Item>) => (
    <button
      onClick={() =>
        append({
          ...item(),
          name,
          text: "",
          y: 0.5,
          fill: "#ff5a4f",
          strokeWidth: 0,
          shadow: false,
          shape: newShape(kind),
          ...more,
        })
      }
    >
      ＋ {name}
    </button>
  );
  return (
    <>
      {add("rect", translate("図形", "Shape"))}
      {add("arrow", translate("矢印", "Arrow"))}
      {add("mosaic", translate("モザイク", "Mosaic"))}
      {db.edit &&
        add("tap", translate("タップ印", "Tap mark"), {
          from: ui.time || undefined,
          to: ui.time + 1,
        })}
    </>
  );
}
export function ShapeFields({ i, shape }: { i: Item; shape: Shape }) {
  const f = field(i),
    s = field(shape),
    line = isLine(shape),
    mosaic = shape.kind === "mosaic",
    px = (key: "w" | "h" | "round", label: string, min: number, max: number) =>
      s.range(key, label, min, max, 1, false);
  if (shape.kind === "tap")
    return (
      <>
        {px("w", translate("印の大きさ", "Mark size"), 40, 600)}
        <div>{f.color("fill", translate("色", "Color"))}</div>
      </>
    );
  return (
    <>
      {!mosaic &&
        s.select(
          "kind",
          translate("形", "Kind"),
          line ? ["arrow", "line"] : ["rect", "ellipse"],
          line
            ? [translate("矢印", "Arrow"), translate("線", "Line")]
            : [translate("長方形", "Rectangle"), translate("楕円", "Ellipse")],
        )}
      {px(
        "w",
        line
          ? translate("長さ", "Length")
          : translate("図形の幅", "Shape width"),
        10,
        3000,
      )}
      {px(
        "h",
        line
          ? translate("太さ", "Thickness")
          : translate("図形の高さ", "Shape height"),
        line ? 2 : 10,
        line ? 200 : 3000,
      )}
      {s.range(
        "angle",
        translate("傾き (°)", "Angle (°)"),
        -180,
        180,
        1,
        false,
      )}
      {(mosaic || shape.kind === "rect") &&
        px("round", translate("図形の角丸", "Rounding"), 0, 800)}
      {mosaic ? (
        s.range(
          "block",
          translate("マスの大きさ", "Block size"),
          16,
          200,
          1,
          false,
        )
      ) : (
        <>
          {s.range("alpha", translate("濃さ", "Opacity"))}
          <div>
            {f.color("fill", translate("塗り", "Fill"))}
            {f.color("stroke", translate("ふち", "Stroke"))}
            {f.check("shadow", translate("影", "Shadow"))}
          </div>
          {f.range(
            "strokeWidth",
            translate("ふちの太さ", "Stroke width"),
            0,
            40,
            1,
            false,
          )}
        </>
      )}
    </>
  );
}
