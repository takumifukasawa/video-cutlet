import type { PointerEvent } from "react";
import { barOf, dragRange, type ItemRange } from "./itemRange";
import { groupMove } from "./groupMove";
import { adds, group, isChosen, selectOnly, toggleChosen } from "./selection";
import { snapAt } from "./snap";
import { selectCue } from "./SubtitleFields";
import type { Cue } from "./subtitles";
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

/** 文字・画像・図形の行。手前にあるものほど上に置く。 */
export function ItemTracks({ gutter }: { gutter: number }) {
  const { visual, clips } = project(),
    d = total(),
    z = ui.zoom;
  if (!d) return null;
  function drag(e: PointerEvent<HTMLElement>, i: Item, cue?: Cue) {
    e.stopPropagation();
    if (adds(e)) return toggleChosen(i.id);
    const el = e.currentTarget,
      edge = (e.target as HTMLElement).dataset.edge,
      { clientX, pointerId } = e,
      { from, to } = cue ?? i,
      key = uid(),
      chosen = edge ? [] : group(),
      together = chosen.includes(i.id),
      still = (o: { id: string }) => !together || !chosen.includes(o.id),
      // 他の行の端と、再生位置に合わせられる。
      edges = [
        ui.time,
        ...clips.filter(still).flatMap((c) => [c.at, c.at + length(c)]),
        ...visual.items
          .filter(still)
          .flatMap<ItemRange>((other) => other.cues ?? [other])
          .filter((other) => other !== (cue ?? i))
          .flatMap((other) => Object.values(barOf(other, d))),
      ];
    let moved = false;
    ui.playing = false;
    const move = groupMove(clips, visual.items, chosen);
    if (together) {
      ui.clip = "";
      ui.selected = i.id;
      render();
    } else if (cue) selectCue(i, cue);
    else selectOnly(i.id);
    el.setPointerCapture(pointerId);
    el.onpointermove = (m) => {
      const dx = m.clientX - clientX;
      if (!el.hasPointerCapture(pointerId) || (!moved && Math.abs(dx) < 3))
        return;
      moved = true;
      const snap = m.shiftKey ? { edges, zoom: z } : undefined;
      change(() => {
        if (together) {
          const { from: at, to: end } = barOf({ from, to }, d),
            free = Math.max(0, at + dx / z);
          return move((snap ? snapAt(free, end - at, edges, z) : free) - at);
        }
        if (!cue)
          return Object.assign(
            i,
            dragRange({ from, to }, edge, dx / z, d, snap),
          );
        // 字幕は両端の時刻を必ず持つ。終わりの無い動画として動かし、終了時刻を残す。
        const next = dragRange({ from, to }, edge, dx / z, Infinity, snap);
        cue.from = next.from ?? 0;
        cue.to = next.to!;
      }, key);
    };
    el.onlostpointercapture = () => {
      el.onpointermove = el.onlostpointercapture = null;
      // 動かさずに離したら、押したものだけを選ぶ。
      if (!moved && together) selectOnly(i.id);
    };
  }
  const bar = (
    i: Item,
    { from, to }: { from: number; to: number },
    name: string,
    cue?: Cue,
  ) => (
    <div
      key={cue?.id}
      className={
        "item-bar" +
        (i.visible ? "" : " off") +
        (cue ? " cue" : "") +
        (cue && cue.id === ui.cue ? " chosen" : "")
      }
      style={{ left: gutter + from * z, width: (to - from) * z }}
      title={
        (cue ? name + "\n" : "") +
        translate(
          "ドラッグで移動、両端で表示する区間を変更",
          "Drag to move. Drag an edge to change when it shows",
        )
      }
      onPointerDown={(e) => drag(e, i, cue)}
    >
      <i data-edge="left" />
      <span>{name}</span>
      <i data-edge="right" />
    </div>
  );
  return (
    <>
      {[...visual.items].reverse().map((i) => {
        const name = i.name || i.text;
        return (
          <div
            key={i.id}
            className={"item-row" + (isChosen(i.id) ? " selected" : "")}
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
                onClick={(e) =>
                  adds(e) ? toggleChosen(i.id) : selectOnly(i.id)
                }
              >
                {name}
              </button>
            </div>
            {i.cues
              ? i.cues.map((c) => bar(i, c, c.text, c))
              : bar(i, barOf(i, d), name)}
          </div>
        );
      })}
    </>
  );
}
