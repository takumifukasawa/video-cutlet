import type { PointerEvent } from "react";
import { barOf, dragRange, type ItemRange } from "./itemRange";
import { groupMove } from "./groupMove";
import { seek } from "./keys";
import {
  change,
  clamp,
  length,
  project,
  render,
  take,
  total,
  ui,
  uid,
  type Clip,
  type Item,
} from "./model";
import { keepRows, room, rowAt, toNewRow, toRow } from "./rows";
import { adds, group, selectOnly, toggleChosen } from "./selection";
import { snapAt } from "./snap";
import { selectCue } from "./SubtitleFields";

/** 動かし始めたとみなす距離（px）。 */
const START = 3;
const rowsIn = (el: HTMLElement) => [
  ...el.querySelectorAll<HTMLElement>("[data-row]"),
];
/** 掴んだ行と、ドラッグを始めたときの各行の位置から、指している行を求める。 */
function rowFinder(el: HTMLElement, target: HTMLElement) {
  const rows = rowsIn(el),
    own = rows.indexOf(target.closest<HTMLElement>("[data-row]")!),
    top = () => el.getBoundingClientRect().top,
    origin = top(),
    rects = rows.map((r) => {
      const { top, bottom } = r.getBoundingClientRect();
      return { top: top - origin, bottom: bottom - origin };
    });
  return { own, at: (y: number) => rowAt(rects, y - top(), own) };
}

/** 行の名前を縦にドラッグして、行ごと重なり順を変える。 */
function dragRow(e: PointerEvent<HTMLElement>, target: HTMLElement) {
  const el = e.currentTarget,
    { clientY, pointerId } = e,
    p = project(),
    { own, at } = rowFinder(el, target),
    row = p.tracks[own],
    others = p.tracks.filter((id) => id !== row),
    key = uid();
  let moved = false;
  el.onpointermove = (m) => {
    if (!m.buttons) return void (el.onpointermove = null);
    if (!moved && Math.abs(m.clientY - clientY) < 5) return;
    // 動かすまでは捕まえない。捕まえると、名前のクリックで選べなくなる。
    if (!moved) el.setPointerCapture(pointerId);
    moved = true;
    ui.playing = false;
    const { index, between } = at(m.clientY),
      next = between && index > own ? index - 1 : index;
    change(() => {
      p.tracks = [...others.slice(0, next), row, ...others.slice(next)];
    }, key);
  };
  el.onpointerup = () => (el.onpointermove = null);
}

/** タイムラインのドラッグ。クリップ、文字・画像・図形、字幕、行、再生位置を扱う。 */
export function timelineDrag(e: PointerEvent<HTMLElement>, gutter: number) {
  const el = e.currentTarget,
    target = e.target as HTMLElement;
  if (target.closest(".layer-name")) return dragRow(e, target);
  if (target.closest(".layer-label")) return;
  const p = project(),
    bar = target.closest<HTMLElement>("[data-id]"),
    c = p.clips.find((c) => c.id === bar?.dataset.id),
    i = p.visual.items.find((i) => i.id === bar?.dataset.id),
    { clientX, clientY, pointerId } = e,
    z = ui.zoom;
  if ((c || i) && adds(e)) return toggleChosen((c ?? i)!.id);
  ui.playing = false;
  if (!c && !i) {
    const time = (x: number) =>
      (x - el.getBoundingClientRect().left - gutter) / z;
    seek(time(clientX));
    el.setPointerCapture(pointerId);
    el.onpointermove = (m) => seek(time(m.clientX));
    el.onpointerup = () => (el.onpointermove = null);
    return;
  }
  const o = (c ?? i)!,
    cue = i?.cues?.find((cue) => cue.id === bar!.dataset.cue),
    edge = target.dataset.edge,
    chosen = edge ? [] : group(),
    together = chosen.includes(o.id),
    finder = rowFinder(el, target),
    restore = keepRows(p),
    [low, high] = room(p, o),
    edit = c
      ? clipEdit(c, edge, low, high)
      : itemEdit(i!, cue ?? i!, edge, low, high),
    still = (other: { id: string }) =>
      other !== o && !(together && chosen.includes(other.id)),
    d = total(),
    // クリップはほかのクリップの端に、文字・画像・図形は再生位置とすべての端に合わせられる。
    edges = p.clips.filter(still).flatMap((c) => [c.at, c.at + length(c)]);
  if (i)
    edges.push(
      ui.time,
      ...p.visual.items
        .filter((other) => still(other) || (cue && other === i))
        .flatMap<ItemRange>((other) => other.cues ?? [other])
        .filter((other) => other !== cue)
        .flatMap((other) => Object.values(barOf(other, d))),
    );
  const move = groupMove(p.clips, p.visual.items, chosen),
    [begin, duration] = c
      ? [c.at, length(c)]
      : (() => {
          const { from, to } = barOf(cue ?? i!, d);
          return [from, to - from];
        })(),
    key = uid(),
    row = uid();
  let moved = false;
  if (together) {
    ui.clip = c?.id ?? "";
    if (i) ui.selected = i.id;
    render();
  } else if (cue) selectCue(i!, cue);
  else selectOnly(o.id);
  el.setPointerCapture(pointerId);
  el.onpointermove = (m) => {
    if (!el.hasPointerCapture(pointerId) || c?.locked) return;
    const x = m.clientX - clientX,
      y = m.clientY - clientY;
    if (!moved && Math.hypot(x, y) < START) return;
    moved = true;
    const dx = Math.abs(x) < START ? 0 : x / z,
      snap = m.shiftKey ? { edges, zoom: z } : undefined;
    change(() => {
      if (edge) return edit(x / z, snap);
      restore();
      if (together) {
        const free = Math.max(0, begin + dx);
        return move(
          (snap && dx ? snapAt(free, duration, edges, z) : free) - begin,
        );
      }
      edit(dx, dx ? snap : undefined);
      // 字幕の 1 件は、行を移さない。
      if (cue) return;
      const { index, between } = finder.at(m.clientY);
      if (between) toNewRow(p, o, index, row);
      else toRow(p, o, p.tracks[index], index > finder.own, row);
    }, key);
  };
  el.onpointerup = (m) => {
    el.onpointermove = null;
    if (moved) return;
    // 動かさずに離したら、押したものだけを選ぶ。
    if (together) selectOnly(o.id);
    if (c) seek((m.clientX - el.getBoundingClientRect().left - gutter) / z);
  };
}
type Snap = { edges: number[]; zoom: number } | undefined;
/** ドラッグした秒数を当てる。端は、同じ行の隣（low と high）で止まる。 */
function clipEdit(
  c: Clip,
  edge: string | undefined,
  low: number,
  high: number,
) {
  const { at, start, end } = c,
    size = length(c),
    longest = take(c.take).duration;
  return (delta: number, snap: Snap) => {
    if (edge === "left") {
      c.start = clamp(
        start + delta * c.speed,
        Math.max(0, start - (at - low) * c.speed),
        Math.max(start, end - 0.05),
      );
      c.at = Math.max(0, at + (c.start - start) / c.speed);
    } else if (edge === "right")
      c.end = clamp(
        end + delta * c.speed,
        Math.min(end, start + 0.05),
        Math.min(longest, start + (high - at) * c.speed),
      );
    else {
      const free = Math.max(0, at + delta);
      c.at = snap ? snapAt(free, size, snap.edges, snap.zoom) : free;
    }
  };
}
function itemEdit(
  i: Item,
  range: ItemRange,
  edge: string | undefined,
  low: number,
  high: number,
) {
  const { from, to } = range,
    d = total();
  return (delta: number, snap: Snap) => {
    if (range !== i) {
      // 字幕は両端の時刻を必ず持つ。終わりの無い動画として動かし、終了時刻を残す。
      const next = dragRange({ from, to }, edge, delta, Infinity, snap);
      range.from = next.from ?? 0;
      range.to = next.to!;
      return;
    }
    const next = dragRange({ from, to }, edge, delta, d, snap);
    if (edge === "left" && low > (next.from ?? 0)) next.from = low;
    if (edge === "right" && high < (next.to ?? Infinity)) next.to = high;
    Object.assign(i, next);
  };
}
