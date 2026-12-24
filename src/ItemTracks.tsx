import type { PointerEvent } from "react";
import { barOf, dragRange } from "./itemRange";
import {
  change,
  length,
  project,
  render,
  total,
  ui,
  uid,
  type Item,
} from "./model";
import { translate } from "./preferences";
import "./itemTracks.css";

function select(i: Item) {
  ui.selected = i.id;
  ui.clip = "";
  render();
}
/** 文字・画像・図形の行。手前にあるものほど上に置く。 */
export function ItemTracks({ gutter }: { gutter: number }) {
  const { visual, clips } = project(),
    d = total(),
    z = ui.zoom;
  if (!d) return null;
  function drag(e: PointerEvent<HTMLElement>, i: Item) {
    e.stopPropagation();
    const el = e.currentTarget,
      edge = (e.target as HTMLElement).dataset.edge,
      { clientX, pointerId } = e,
      old = { from: i.from, to: i.to },
      key = uid(),
      // 他の行の端と、再生位置に合わせられる。
      edges = [
        ui.time,
        ...clips.flatMap((c) => [c.at, c.at + length(c)]),
        ...visual.items
          .filter((other) => other !== i)
          .flatMap((other) => Object.values(barOf(other, d))),
      ];
    let moved = false;
    ui.playing = false;
    select(i);
    el.setPointerCapture(pointerId);
    el.onpointermove = (m) => {
      const dx = m.clientX - clientX;
      if (!el.hasPointerCapture(pointerId) || (!moved && Math.abs(dx) < 3))
        return;
      moved = true;
      const snap = m.shiftKey ? { edges, zoom: z } : undefined;
      change(
        () => Object.assign(i, dragRange(old, edge, dx / z, d, snap)),
        key,
      );
    };
    el.onlostpointercapture = () => {
      el.onpointermove = el.onlostpointercapture = null;
    };
  }
  return (
    <>
      {[...visual.items].reverse().map((i) => {
        const { from, to } = barOf(i, d),
          name = i.name || i.text;
        return (
          <div
            key={i.id}
            className={
              "item-row" + (!ui.clip && ui.selected === i.id ? " selected" : "")
            }
          >
            <div className="layer-label">
              <button
                aria-label={translate("非表示", "Hide")}
                title={translate("非表示", "Hide")}
                aria-pressed={!i.visible}
                onClick={() => change(() => (i.visible = !i.visible))}
              >
                {i.visible ? "◉" : "○"}
              </button>
              <button
                className="layer-name"
                title={name}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => select(i)}
              >
                {name}
              </button>
            </div>
            <div
              className={"item-bar" + (i.visible ? "" : " off")}
              style={{ left: gutter + from * z, width: (to - from) * z }}
              title={translate(
                "ドラッグで移動、両端で表示する区間を変更",
                "Drag to move. Drag an edge to change when it shows",
              )}
              onPointerDown={(e) => drag(e, i)}
            >
              <i data-edge="left" />
              <span>{name}</span>
              <i data-edge="right" />
            </div>
          </div>
        );
      })}
    </>
  );
}
