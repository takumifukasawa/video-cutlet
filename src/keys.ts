import {
  copyClip,
  change,
  clamp,
  db,
  layersAt,
  length,
  project,
  render,
  total,
  ui,
  uid,
  undo,
} from "./model";
import { toggle } from "./Preview";
import { mergeSpans } from "./groupMove";
import { editGroup, group } from "./selection";
import { rippleRange } from "./exportRange";
import { rippleVisual } from "./subtitles";
import { rippleCut, rippleTime } from "./ripple";
export function seek(t: number) {
  ui.playing = false;
  ui.time = clamp(t, 0, total());
  render();
}
export function play() {
  if (!total()) return;
  if (ui.time >= total()) ui.time = 0;
  ui.playing = !ui.playing;
  render();
}
export function stage(n: number) {
  if (configured())
    change(() => (db.settings.stage = Math.max(1, db.settings.stage + n)));
}
import { config } from "./model";
const configured = () => config.stage && !ui.busy;
export function split() {
  const hit = layersAt(ui.time).find(
    ({ c }) => !c.locked && (!ui.clip || ui.clip === c.id),
  );
  if (!hit || Math.min(hit.time - hit.c.start, hit.c.end - hit.time) < 0.05)
    return;
  change(() => {
    const { c, time } = hit,
      r = copyClip(c, {
        at: ui.time,
        start: time,
        id: uid(),
        fadeIn: undefined,
      });
    c.end = time;
    // 切った所にはフェードを残さない。
    c.fadeOut = undefined;
    project().clips.splice(project().clips.indexOf(c) + 1, 0, r);
    ui.clip = r.id;
  });
}
/** 選んだ文字・画像・図形を消す。字幕は、選んだ 1 件があればそれだけを消す。クリップを選んでいるときはクリップが優先される。 */
function removeItem() {
  const { items } = project().visual,
    i = items.findIndex((i) => i.id === ui.selected);
  if (i < 0) return;
  const cues = items[i].cues,
    n = cues?.findIndex((c) => c.id === ui.cue) ?? -1;
  change(() => (n >= 0 ? cues!.splice(n, 1) : items.splice(i, 1)));
}
export function duplicate(remove = false) {
  if (group().length) return editGroup(remove);
  if (remove && !ui.clip) return removeItem();
  const list = project().clips,
    i = list.findIndex((c) => c.id === ui.clip);
  if (i < 0 || list[i].locked) return;
  change(() => {
    if (remove) {
      list.splice(i, 1);
      ui.clip = "";
    } else list.splice(i, 0, copyClip(list[i], { id: (ui.clip = uid()) }));
    ui.playing = false;
  });
}
/** 選んだクリップの区間を全レイヤーから除き、後ろを詰める。複数選んでいれば、それぞれの区間を除く。 */
export function ripple() {
  const p = project(),
    ids = [ui.clip, ...group()],
    spans = mergeSpans(
      p.clips
        .filter((c) => ids.includes(c.id) && !c.locked)
        .map((c) => [c.at, c.at + length(c)]),
    );
  if (!spans.length) return;
  ui.playing = false;
  for (const [from, to] of spans) ui.time = rippleTime(ui.time, from, to);
  change(() => {
    // 後ろから除くので、手前の区間の時刻は変わらない。
    for (const [from, to] of spans) {
      p.clips = rippleCut(p.clips, from, to, copyClip, uid);
      p.visual.items = rippleVisual(p.visual.items, from, to);
      p.range = rippleRange(p.range, from, to);
    }
    ui.group = [];
    ui.clip = "";
  });
}
export function keys(e: KeyboardEvent) {
  if (
    e.defaultPrevented ||
    e.isComposing ||
    e.altKey ||
    document.querySelector("dialog[open], .color-picker:popover-open")
  )
    return;
  const key = e.key.toLowerCase(),
    mod = e.metaKey || e.ctrlKey;
  if (
    mod &&
    (key === "z" || key === "y") &&
    !ui.busy &&
    (e.view === window ||
      !(e.target as HTMLElement).closest?.("input,textarea,[contenteditable]"))
  ) {
    if ((e.target as HTMLElement).closest?.(".vn input")) return;
    e.preventDefault();
    e.stopPropagation();
    undo(key === "y" || e.shiftKey);
    return;
  }
  const el = e.target as HTMLElement;
  if (
    el.closest?.("textarea,input,select,.vn,[contenteditable=true]") ||
    e.altKey
  )
    return;
  if (key === " " && el.closest?.("button,summary")) return;
  const dir = key === "arrowleft" ? -1 : key === "arrowright" ? 1 : 0;
  if (!db.edit && !mod && !e.shiftKey && key === "r") {
    if (!e.repeat) void toggle();
  } else if (ui.busy) return;
  else if (db.edit && mod && key === "d") duplicate();
  else if (mod) return;
  else if (!db.edit && dir && configured()) stage(dir);
  else if (!db.edit) return;
  else if (dir) seek(ui.time + dir * (e.shiftKey ? 1 : 1 / 60));
  else if (key === "home" || key === "end") seek(key === "home" ? 0 : total());
  else if (key === " ") play();
  else if (key === "s") split();
  else if (["backspace", "delete"].includes(key)) {
    if (e.shiftKey) ripple();
    else duplicate(true);
  } else return;
  e.preventDefault();
  e.stopPropagation();
}
