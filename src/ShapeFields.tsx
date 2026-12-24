import { field } from "./Controls";
import type { Item } from "./model";
import { translate } from "./preferences";
import type { Shape } from "./shapes";

export function ShapeFields({ i, shape }: { i: Item; shape: Shape }) {
  const f = field(i),
    s = field(shape);
  return (
    <>
      {s.select(
        "kind",
        translate("形", "Kind"),
        ["rect", "ellipse"],
        [translate("長方形", "Rectangle"), translate("楕円", "Ellipse")],
      )}
      {s.range("w", translate("図形の幅", "Shape width"), 10, 3000, 1, false)}
      {s.range(
        "h",
        translate("図形の高さ", "Shape height"),
        10,
        3000,
        1,
        false,
      )}
      {shape.kind === "rect" &&
        s.range("round", translate("図形の角丸", "Rounding"), 0, 800, 1, false)}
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
  );
}
