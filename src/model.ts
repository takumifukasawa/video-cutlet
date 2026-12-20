import { available, clearHistory, remember, step } from "./history";
import { initialLayouts, type Layouts } from "./layout";
import {
  applyPreferences,
  defaults,
  type Preferences,
  translate,
} from "./preferences";
import type { Value } from "./adMode";
import { base, file, load, read, save } from "./storage";
export const uid = () => crypto.randomUUID() as string;
export const sizes = {
  "4:5": [1600, 2000],
  "9:16": [1080, 1920],
  "1:1": [1600, 1600],
};
export const presets = {
  全面: [0, 0, 1, 1],
  上下に余白: [0, 0.16, 1, 0.68],
  カード: [0.06, 0.2, 0.88, 0.62],
};
export const fonts = {
  "M PLUS 1 Black": '900 @px "M PLUS 1"',
  "M PLUS 1 Bold": '700 @px "M PLUS 1"',
  "ヒラギノ角ゴ W8": '800 @px "Hiragino Sans"',
  ゴシック: "bold @px sans-serif",
};
export const item = (asset = "", name = "") => ({
  id: uid(),
  asset,
  name,
  visible: true,
  x: 0.5,
  y: asset ? 0.88 : 0.12,
  anim: asset ? "ぽよん" : "なし",
  width: 0.5,
  text: translate("テキスト", "Text"),
  size: 110,
  font: Object.keys(fonts)[0] as keyof typeof fonts,
  fill: "#ffffff",
  stroke: "#1a1a1a",
  strokeWidth: 14,
  shadow: true,
  band: false,
  bandColor: "#000000",
  bandAlpha: 0.6,
});
export type Item = ReturnType<typeof item>;
export type Point = { t: number; x: number; y: number; down: boolean };
export type Take = {
  audioOnly?: boolean;
  silent?: boolean;
  id: string;
  name: string;
  width: number;
  height: number;
  duration: number;
  thumb: string;
  points: Point[];
  created: number;
};
export type Clip = {
  at: number;
  hidden?: boolean;
  muted?: boolean;
  locked?: boolean;
  volume: number;
  opacity: number;
  id: string;
  take: string;
  start: number;
  end: number;
  speed: number;
};
const initial = {
  aspect: "4:5" as keyof typeof sizes,
  stage: 1,
  params: "",
  gameParams: {} as Record<string, Value>,
  fps: 60,
  autoAdd: false,
};
export function timeline(name: string) {
  return {
    id: uid(),
    name,
    project: {
      clips: [] as Clip[],
      frame: null as number[] | null,
      bgm: {
        asset: "",
        name: "",
        volume: 0.8,
        offset: 0,
        loop: true,
        fadeIn: 0.3,
        fadeOut: 0.8,
      },
      gameVolume: 1,
      scale: 0.5,
      fps: 60,
      visual: {
        game: [...presets.全面],
        zoom: 1,
        rotation: 0,
        bg: "#101418",
        radius: 0,
        shadow: false,
        items: [] as Item[],
        hand: { show: true, size: 220, ripple: true, dx: 0, dy: 0 },
      },
    },
  };
}
export type Project = ReturnType<typeof timeline>["project"];
export type Visual = Project["visual"];
export const config = await read<{
  game: string;
  preferences?: Partial<Preferences>;
  name: string;
  path: string;
  stage: string;
  selector: string;
}>(base + "config");
applyPreferences({ ...defaults, ...config.preferences });
const defaultLayouts = () => ({
  record: initialLayouts(false),
  edit: initialLayouts(true),
});
export const db = await load({
  layouts: defaultLayouts(),
  settings: initial,
  takes: [] as Take[],
  lines: [timeline(translate("動画 1", "Video 1"))],
  index: 0,
  edit: false,
});
for (const { project } of db.lines) {
  project.visual.zoom ??= 1;
  project.visual.rotation ??= 0;
}
db.layouts ??= defaultLayouts();
export const mode = () => (db.edit ? "edit" : "record");
export const active = () => db.lines[db.index];
export const project = () => active().project;
export const take = (id: string) => db.takes.find((t) => t.id === id)!;
export const length = (c: Clip) => (c.end - c.start) / c.speed;
for (const { project: p } of db.lines) {
  let at = 0;
  for (const c of p.clips) {
    c.at ??= at;
    c.volume ??= 1;
    c.opacity ??= 1;
    at = c.at + length(c);
  }
  const first = p.clips[0] && take(p.clips[0].take);
  if (!p.frame && first && !first.audioOnly)
    p.frame = [first.width, first.height];
}
export const frameSize = (p = project()) =>
  p.frame ?? sizes[db.settings.aspect];
export const total = (clips = project().clips) =>
  clips.reduce((s, c) => Math.max(s, c.at + length(c)), 0);
export const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(n, b));
export function layersAt(t: number, clips = project().clips) {
  return clips
    .filter((c) => t >= c.at && t < c.at + length(c))
    .map((c) => ({ c, time: c.start + (t - c.at) * c.speed }));
}
export const movie = (id: string) =>
  "takes/" + id + (take(id)?.audioOnly ? ".audio" : ".mp4");
export const asset = (id: string) => file("assets/" + id);
export function add(t: Take, at = total()) {
  const p = project();
  if (!t.audioOnly) p.frame ??= [t.width, t.height];
  p.clips.unshift({
    at,
    volume: 1,
    opacity: 1,
    id: uid(),
    take: t.id,
    start: 0,
    end: t.duration,
    speed: 1,
  });
}
export const ui = {
  busy: "",
  msg: "",
  time: 0,
  clip: "",
  selected: "",
  placing: false,
  playing: false,
  reload: 0,
  zoom: 60,
};
let version = 0;
const listeners = new Set<() => void>();
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export const snapshot = () => version;
export function render() {
  version++;
  listeners.forEach((fn) => fn());
}
let timer = 0;
export function notice(msg: unknown) {
  ui.msg = String(msg);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    ui.msg = "";
    render();
  }, 6000);
  render();
}
let pending = Promise.resolve(),
  dirty = 0,
  revision = 0;
export function persist() {
  render();
  const id = ++revision;
  dirty = id;
  pending = pending
    .then(async () => {
      if (id !== revision) return;
      await save("project.json", JSON.stringify(db));
      if (id === revision) dirty = 0;
    })
    .catch(notice);
  return pending;
}
window.onbeforeunload = (e) => {
  if (ui.busy || dirty) e.preventDefault();
};

function scopes() {
  return [active().id, mode(), ...(db.edit ? ["library"] : ["settings"])];
}
export const canUndo = (redo: boolean) => available(redo, scopes());
export function undo(redo: boolean) {
  if (ui.busy || !step(redo, scopes())) return;
  ui.time = clamp(ui.time, 0, total());
  ui.playing = false;
  void persist();
}
export function updateLayout(next: Layouts) {
  const tab = mode(),
    before = db.layouts[tab];
  if (JSON.stringify(before) === JSON.stringify(next)) return;
  const apply = (layout: Layouts) => {
    db.layouts[tab] = layout;
  };
  remember(
    tab,
    "",
    () => apply(before),
    () => apply(next),
  );
  apply(next);
  void persist();
}
type Line = ReturnType<typeof timeline>;
export function rename(target: Take | Line, name: string) {
  const old = target.name;
  if (name === old) return;
  remember(
    "project" in target ? target.id : "library",
    "name-" + target.id,
    () => (target.name = old),
    () => (target.name = name),
  );
  target.name = name;
  void persist();
}
export function changeLines(next: Line[], index: number) {
  const old = db.lines,
    oldIndex = db.index;
  function apply(lines: Line[], n: number) {
    db.lines = lines;
    db.index = n;
    ui.clip = "";
    ui.time = 0;
    ui.playing = false;
    ui.selected = "";
  }
  remember(
    "library",
    "",
    () => apply(old, oldIndex),
    () => apply(next, index),
  );
  apply(next, index);
  void persist();
}
export function change(fn: () => void, key = "") {
  const line = active();
  function snapshot() {
    return {
      project: JSON.stringify(line.project),
      settings: JSON.stringify(db.settings),
      clip: ui.clip,
      selected: ui.selected,
    };
  }
  const before = snapshot();
  fn();
  const after = snapshot(),
    projectChanged = before.project !== after.project,
    settingsChanged = before.settings !== after.settings;
  if (!projectChanged && !settingsChanged) return;
  function apply(state: ReturnType<typeof snapshot>) {
    if (projectChanged) {
      line.project = JSON.parse(state.project);
      ui.clip = state.clip;
      ui.selected = state.selected;
    }
    if (settingsChanged) {
      const next = JSON.parse(state.settings);
      if (
        next.stage !== db.settings.stage ||
        JSON.stringify(next.gameParams) !==
          JSON.stringify(db.settings.gameParams)
      )
        ui.reload++;
      db.settings = next;
    }
  }
  remember(
    settingsChanged ? "settings" : line.id,
    key,
    () => apply(before),
    () => apply(after),
  );
  ui.time = clamp(ui.time, 0, total());
  void persist();
}
export async function removeTake(id: string) {
  const path = movie(id);
  db.takes = db.takes.filter((t) => t.id !== id);
  for (const l of db.lines)
    l.project.clips = l.project.clips.filter((c) => c.take !== id);
  clearHistory();
  ui.time = 0;
  ui.playing = false;
  await persist();
  if (!dirty) await save(path).catch(notice);
}
