import { available, clearHistory, remember, step } from "./history";
import { initialLayouts, type Layouts } from "./layout";
import {
  applyPreferences,
  defaults,
  type Preferences,
  translate,
} from "./preferences";
import type { Value } from "./adMode";
import { cloneTransform, fitBox, type TransformValue } from "./layerGeometry";
import type { ItemRange } from "./itemRange";
import type { Crop } from "./crop";
import type { Zoom } from "./clipZoom";
import type { Shape } from "./shapes";
import type { Cue } from "./subtitles";
import { outputFps } from "./frameRate";
import { migrate, VERSION } from "./migrate";
import { fits, tidyRows } from "./rows";
import { base, fail, file, load, read, save, useData } from "./storage";
export const uid = () => crypto.randomUUID() as string;
export const sizes = {
  "4:5": [1600, 2000],
  "9:16": [1080, 1920],
  "1:1": [1600, 1600],
};
export const fullFrame = [0, 0, 1, 1];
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
export type Item = ReturnType<typeof item> &
  ItemRange & { row?: string; shape?: Shape; cues?: Cue[] };
export type Point = { t: number; x: number; y: number; down: boolean };
export type Take = {
  audioOnly?: boolean;
  silent?: boolean;
  /** 読み込んだ素材。録画したテイクには付けない。 */
  imported?: boolean;
  /** 音声はあるが、デコードできないため使わない。silent も付ける。 */
  lostAudio?: boolean;
  /** 最も速く動く部分の fps。以前に作ったテイクと、調べられなかった素材には無い。 */
  fps?: number;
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
  /** 置いた行の ID。無ければ、変更の終わりに新しい行が作られる。 */
  row?: string;
  at: number;
  hidden?: boolean;
  muted?: boolean;
  locked?: boolean;
  volume: number;
  opacity: number;
  /** 映像と音声のフェード（タイムラインの秒）。 */
  fadeIn?: number;
  fadeOut?: number;
  /** 映像の一部を拡大する区間。 */
  zooms?: Zoom[];
  id: string;
  take: string;
  start: number;
  end: number;
  speed: number;
  /** 動画の位置・倍率・回転。visual の同名の値は録画画面だけで使う。 */
  transform: TransformValue;
  /** 映像の切り取り。無ければ全体を出す。 */
  crop?: Crop;
  /** 余白を、同じ映像のぼかしで埋める。 */
  backdrop?: boolean;
};
/** 操作を分けるため、変形の値を共有しない写しを作る。 */
export const copyClip = (c: Clip, values: Partial<Clip>): Clip => ({
  ...c,
  transform: cloneTransform(c.transform),
  zooms: c.zooms?.map((z) => ({ ...z })),
  crop: c.crop && { ...c.crop },
  ...values,
});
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
      /** 行の ID。手前から並べる。クリップと、文字・画像・図形が同じ行を使える。 */
      tracks: [] as string[],
      clips: [] as Clip[],
      frame: null as number[] | null,
      /** 書き出す範囲（秒）。無ければ全体。 */
      range: undefined as ItemRange | undefined,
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
        game: [...fullFrame],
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
  game: string | null;
  title: string;
  preferences?: Partial<Preferences>;
  name: string;
  path: string;
  stage: string;
  selector: string;
}>(base + "config" + location.search).catch((e) => fail(String(e.message)));
applyPreferences({ ...defaults, ...config.preferences });
if (!config.title)
  fail(
    translate(
      "更新前のサーバーが動いています。サーバーを終了して起動し直してください。",
      "An older server is still running. Quit it and start the app again.",
    ),
  );
useData(config.name);
const defaultLayouts = () => ({
  record: initialLayouts(false),
  edit: initialLayouts(true),
});
const fresh = () => ({
  version: VERSION,
  layouts: defaultLayouts(),
  settings: initial,
  takes: [] as Take[],
  lines: [timeline(translate("動画 1", "Video 1"))],
  index: 0,
  edit: false,
});
async function restore(): Promise<ReturnType<typeof fresh>> {
  const stored = await load();
  if (!stored) return fresh();
  const data = migrate(stored);
  if (!data)
    return fail(
      translate(
        "新しいバージョンの Video Cutlet で保存されたプロジェクトです。アプリを更新してから開いてください。",
        "This project was saved by a newer version of Video Cutlet. Update the app to open it.",
      ),
    );
  return { ...fresh(), ...data } as ReturnType<typeof fresh>;
}
export const db = await restore();
// ゲームの無いプロジェクトには録画画面がない。
if (!config.game) db.edit = true;
export const mode = () => (db.edit ? "edit" : "record");
export const active = () => db.lines[db.index];
export const project = () => active().project;
export const take = (id: string) => db.takes.find((t) => t.id === id)!;
export const length = (c: Clip) => (c.end - c.start) / c.speed;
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
/** 映像の縦横比に合わせた、box の中の位置と大きさ。 */
export function fitTake(t: Take, box = fullFrame) {
  const [w, h] = frameSize();
  return fitBox(box, [t.width, t.height], [w, h]);
}
export function add(t: Take, at = total()) {
  const p = project();
  if (!t.audioOnly) {
    // 最初の映像に合わせる。後から置いた映像では変えない。
    if (t.fps && !p.frame && p.clips.every((c) => take(c.take).audioOnly))
      p.fps = outputFps(t.fps);
    p.frame ??= [t.width, t.height];
  }
  // 録画したテイクは録画画面の見た目を引き継ぐ。
  const transform =
    config.game && !t.imported
      ? cloneTransform(p.visual)
      : { game: [...fullFrame], zoom: 1, rotation: 0 };
  if (!t.audioOnly) transform.game = fitTake(t, transform.game);
  // 同じ種類の一番手前の行が空いていれば、そこに並べる。
  const span: [number, number] = [at, at + t.duration],
    front = p.clips.find((c) => !take(c.take).audioOnly === !t.audioOnly),
    id = uid();
  p.clips.unshift({
    row:
      front && fits(p, front.row!, { ...front, id }, span)
        ? front.row
        : undefined,
    at,
    volume: 1,
    opacity: 1,
    id,
    take: t.id,
    start: 0,
    end: t.duration,
    speed: 1,
    transform,
  });
}
export const ui = {
  busy: "",
  msg: "",
  time: 0,
  clip: "",
  selected: "",
  cue: "",
  /** まとめて選んだものの ID。読むときは selection.ts の group を使う。 */
  group: [] as string[],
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
  tidyRows(line.project, uid);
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
  for (const { project: p } of db.lines) {
    p.clips = p.clips.filter((c) => c.take !== id);
    tidyRows(p, uid);
  }
  clearHistory();
  ui.time = 0;
  ui.playing = false;
  await persist();
  if (!dirty) await save(path).catch(notice);
}
