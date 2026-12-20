import { preferences, translate } from "./preferences";
import { Panel, field, Upload } from "./Controls";
import {
  change,
  fonts,
  item,
  presets,
  project,
  render,
  ui,
  uid,
  type Item,
} from "./model";
function Layer({ i }: { i: Item }) {
  const f = field(i);
  return (
    <>
      {i.asset ? (
        f.range("width", translate("幅", "Width"), 0.05)
      ) : (
        <>
          <textarea
            value={i.text}
            onChange={(e) => change(() => (i.text = e.target.value), "text")}
          />
          {f.select(
            "font",
            translate("フォント", "Font"),
            Object.keys(fonts),
            Object.keys(fonts).map((f) =>
              f === "ゴシック"
                ? translate(f, "Sans-serif")
                : f === "ヒラギノ角ゴ W8"
                  ? translate(f, "Hiragino Sans W8")
                  : f,
            ),
          )}
          {f.range("size", translate("大きさ", "Size"), 20, 300, 1, false)}
          <div>
            {f.color("fill", translate("文字色", "Fill"))}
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
          <div>
            {f.check("band", translate("帯", "Banner"))}
            {i.band && f.color("bandColor", translate("色", "Color"))}
          </div>
          {i.band && f.range("bandAlpha", translate("濃さ", "Opacity"))}
        </>
      )}
      {f.range("x", translate("横", "X"))}
      {f.range("y", translate("縦", "Y"))}
      {f.select(
        "anim",
        translate("動き", "Animation"),
        ["なし", "ぽよん", "はねる", "ゆれる", "点滅"],
        preferences.language === "en"
          ? ["None", "Pop", "Bounce", "Wobble", "Blink"]
          : undefined,
      )}
    </>
  );
}
export function Visual() {
  const v = project().visual,
    f = field(v),
    r = field(v.game),
    h = field(v.hand),
    list = v.items,
    selected = list.find((i) => i.id === ui.selected);
  function append(i: Item) {
    change(() => {
      list.push(i);
      ui.selected = i.id;
    });
  }
  return (
    <>
      <Panel title={translate("画面", "Canvas")}>
        {f.color("bg", translate("背景色", "Background"))}
        <div>
          {Object.entries(presets).map(([k, a]) => (
            <button
              key={k}
              className={
                v.zoom === 1 && v.rotation === 0 && String(a) === String(v.game)
                  ? "on"
                  : ""
              }
              onClick={() =>
                change(() => {
                  v.game = [...a];
                  v.zoom = 1;
                  v.rotation = 0;
                })
              }
            >
              {translate(
                k,
                (
                  {
                    全面: "Fill",
                    上下に余白: "Letterbox",
                    カード: "Card",
                  } as Record<string, string>
                )[k],
              )}
            </button>
          ))}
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
        {f.range(
          "radius",
          translate("角の丸み", "Corner radius"),
          0,
          160,
          1,
          false,
        )}
        {f.check("shadow", translate("影", "Shadow"))}
      </Panel>
      <Panel title={translate("文字と画像", "Text & images")}>
        <div>
          <button onClick={() => append(item())}>
            {translate("＋ 文字", "＋ Text")}
          </button>
          <Upload
            accept="image/*"
            label={translate("＋ 画像", "＋ Image")}
            done={(id, n) => append(item(id, n))}
          />
          <button
            className={ui.placing ? "on" : ""}
            onClick={() => {
              ui.placing = !ui.placing;
              render();
            }}
          >
            {translate("配置モード", "Arrange")}
          </button>
        </div>
        {list.map((i, k) => (
          <div key={i.id}>
            {field(i).check("visible", "")}
            <button
              className={"grow " + (selected === i ? "on" : "")}
              onClick={() => {
                ui.selected = i.id;
                render();
              }}
            >
              {i.name || i.text}
            </button>
            {[-1, 1].map((n) => (
              <button
                key={n}
                disabled={!list[k + n]}
                onClick={() =>
                  change(() => {
                    list.splice(k, 1);
                    list.splice(k + n, 0, i);
                  })
                }
              >
                {n < 0 ? "↑" : "↓"}
              </button>
            ))}
            <button onClick={() => append({ ...i, id: uid() })}>
              {translate("複製", "Duplicate")}
            </button>
            <button onClick={() => change(() => list.splice(k, 1))}>
              {translate("削除", "Delete")}
            </button>
          </div>
        ))}
        {selected && <Layer i={selected} />}
      </Panel>
      <Panel title={translate("手のアイコン", "Hand cursor")}>
        <div>
          {h.check("show", translate("表示", "Show"))}
          {h.check("ripple", translate("タップの波紋", "Tap ripple"))}
        </div>
        {h.range("size", translate("大きさ", "Size"), 60, 320, 1, false)}
        {h.range("dx", translate("指先の横", "X offset"), -1)}
        {h.range("dy", translate("指先の縦", "Y offset"), -1)}
        <button onClick={() => change(() => (v.hand.dx = v.hand.dy = 0))}>
          {translate("指先をポインターに戻す", "Reset fingertip position")}
        </button>
      </Panel>
    </>
  );
}
