import { barOf } from "./itemRange";
import { FadeMarks } from "./FadeFields";
import {
  change,
  length,
  project,
  take,
  total,
  ui,
  type Clip,
  type Item,
} from "./model";
import { translate } from "./preferences";
import { inRow, spanOf } from "./rows";
import { adds, isChosen, selectOnly, toggleChosen } from "./selection";
import { Waveform } from "./Waveform";
import { ZoomMarks } from "./ZoomFields";
import "./itemTracks.css";

/** タイムラインの行。手前にあるものほど上に置く。1 行にクリップと文字・画像・図形を並べられる。 */
export function TimelineRows({ gutter }: { gutter: number }) {
  const p = project();
  if (!total()) return null;
  let n = 0;
  return p.tracks.map((row) => {
    const things = inRow(p, row),
      clips = p.clips.filter((c) => c.row === row),
      items = p.visual.items.filter((i) => i.row === row);
    return (
      <div
        key={row}
        data-row={row}
        className={
          (clips.length ? "layer-row" : "item-row") +
          (things.some((o) => isChosen(o.id)) ? " selected" : "")
        }
      >
        <RowLabel clips={clips} items={items} n={clips.length ? ++n : 0} />
        {clips.map((c) => (
          <ClipBar key={c.id} c={c} gutter={gutter} />
        ))}
        {items.map((i) => (
          <ItemBars key={i.id} i={i} gutter={gutter} />
        ))}
      </div>
    );
  });
}
const nameOf = (o: Clip | Item) =>
  "take" in o ? take(o.take).name : o.name || o.text;

function RowLabel({
  clips,
  items,
  n,
}: {
  clips: Clip[];
  items: Item[];
  n: number;
}) {
  const things = [...clips, ...items].sort(
      (a, b) => spanOf(a)[0] - spanOf(b)[0],
    ),
    free = clips.filter((c) => !c.locked),
    movies = clips.filter((c) => !take(c.take).audioOnly),
    name = things.map(nameOf).join("\n"),
    hidden = movies.every((c) => c.hidden) && items.every((i) => !i.visible);
  const button = (
    label: string,
    icon: string,
    on: boolean,
    disabled: boolean,
    set: () => void,
  ) => (
    <button
      aria-label={label}
      title={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={() => change(set)}
    >
      {icon}
    </button>
  );
  // 行のボタンは、行にあるすべてに効く。
  const muted = clips.every((c) => c.muted),
    locked = clips.every((c) => c.locked);
  function select() {
    const [now] = things.filter((o) => {
      const [from, to] = spanOf(o);
      return ui.time >= from && ui.time < to;
    });
    return (now ?? things[0]).id;
  }
  return (
    <div className="layer-label">
      {movies.length || items.length ? (
        button(
          movies.length
            ? translate("映像を非表示", "Hide video")
            : translate("非表示", "Hide"),
          hidden ? "○" : "◉",
          hidden,
          !free.length && !items.length,
          () => {
            for (const c of free) c.hidden = !hidden;
            for (const i of items) i.visible = hidden;
          },
        )
      ) : (
        <span>♫</span>
      )}
      {!!clips.length &&
        button(translate("ミュート", "Mute"), "M", muted, !free.length, () => {
          for (const c of free) c.muted = !muted;
        })}
      {!!clips.length &&
        button(translate("ロック", "Lock"), "L", locked, false, () => {
          for (const c of clips) c.locked = !locked;
        })}
      <button
        className="layer-name"
        title={
          name +
          "\n" +
          translate(
            "縦にドラッグで重なり順を変更",
            "Drag up or down to change the stacking order",
          )
        }
        onClick={(e) =>
          adds(e) ? toggleChosen(select()) : selectOnly(select())
        }
      >
        {!!n && n + "　"}
        {nameOf(things[0])}
      </button>
    </div>
  );
}
function ClipBar({ c, gutter }: { c: Clip; gutter: number }) {
  const info = take(c.take),
    z = ui.zoom;
  return (
    <div
      data-id={c.id}
      className={
        "clip " +
        (info.audioOnly ? "audio " : "") +
        (isChosen(c.id) ? "chosen " : "") +
        (c.locked ? "locked" : "")
      }
      style={{ left: gutter + c.at * z, width: length(c) * z }}
    >
      <i data-edge="left" />
      {info.thumb && <img draggable={false} src={info.thumb} />}
      {!info.silent && (
        <Waveform
          take={info}
          at={c.at}
          start={c.start}
          end={c.end}
          speed={c.speed}
          zoom={z}
          gutter={gutter}
        />
      )}
      <FadeMarks c={c} zoom={z} />
      <ZoomMarks c={c} zoom={z} />
      <span>
        {info.audioOnly ? "♫ " : ""}
        {info.name}　×{c.speed}　{length(c).toFixed(2)}s
      </span>
      <i data-edge="right" />
    </div>
  );
}
function ItemBars({ i, gutter }: { i: Item; gutter: number }) {
  const d = total(),
    z = ui.zoom;
  return (i.cues ?? [undefined]).map((cue) => {
    const { from, to } = cue ?? barOf(i, d),
      name = cue?.text ?? nameOf(i);
    return (
      <div
        key={cue?.id ?? i.id}
        data-id={i.id}
        data-cue={cue?.id}
        className={
          "item-bar" +
          (i.visible ? "" : " off") +
          (cue ? " cue" : "") +
          ((cue ? cue.id === ui.cue : isChosen(i.id)) ? " chosen" : "")
        }
        style={{ left: gutter + from * z, width: (to - from) * z }}
        title={
          (cue ? name + "\n" : "") +
          translate(
            "ドラッグで移動、両端で表示する区間を変更",
            "Drag to move. Drag an edge to change when it shows",
          )
        }
      >
        <i data-edge="left" />
        <span>{name}</span>
        <i data-edge="right" />
      </div>
    );
  });
}
