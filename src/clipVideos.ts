import { notice, movie, take, type Clip } from "./model";
import { file } from "./storage";
import type { Layer } from "./upcoming";

/** 切れ目の前に無音で動かし始める時間（秒）。再生の開始の遅れを切れ目より前に済ませる。 */
const LEAD = 0.25;
/** 切れ目で開始位置より少し先に着かせる時間（秒）。削った部分のコマを見せない。 */
const EARLY = 0.015;
/** 時計とのずれの許容値（秒）。超えたらシークで合わせる。 */
const DRIFT = 0.08;
/** 再生が始まらない動画を待つ上限（ミリ秒）。 */
const PATIENCE = 500;

type Item = {
  take: string;
  video: HTMLVideoElement;
  /** 動き出すのを待っている位置と、待ち始めた時刻。 */
  waiting?: { from: number; since: number };
  /** シーク中に代わりに出す絵。 */
  held?: HTMLCanvasElement;
};

/** タイムラインのクリップを再生する video 要素を管理する。 */
export function clipVideos() {
  const items = new Map<string, Item>(),
    warm = document.createElement("canvas").getContext("2d")!;
  function create(id: string): Item {
    const video = document.createElement("video");
    video.preload = "auto";
    video.onerror = () => notice(video.error?.message);
    video.src = file(movie(id));
    video.preservesPitch = false;
    return { take: id, video };
  }
  function discard({ video }: Item) {
    video.pause();
    video.onerror = null;
    video.removeAttribute("src");
    video.load();
  }
  function seek(item: Item, to: number) {
    const { video } = item;
    if (video.readyState >= 2 && video.videoWidth) {
      const el = (item.held ??= document.createElement("canvas"));
      el.width = video.videoWidth;
      el.height = video.videoHeight;
      el.getContext("2d")!.drawImage(video, 0, 0);
    }
    video.currentTime = to;
  }
  function start(item: Item, now: number) {
    const { video } = item;
    if (!video.paused || video.ended) return;
    item.waiting ??= { from: video.currentTime, since: now };
    void video.play().catch(() => {});
  }
  const clamp = (video: HTMLVideoElement, t: number) =>
    Math.min(t, Math.max(0, video.duration - 0.001));

  return {
    pause() {
      for (const item of items.values()) {
        item.video.pause();
        item.waiting = undefined;
      }
    },
    /** 使う動画を揃える。続きのクリップには、終わったクリップの動画を渡す。 */
    keep(active: Layer[], next: { c: Clip }[]) {
      const used = new Set([...active, ...next].map(({ c }) => c.id)),
        spare = [...items].filter(([id]) => !used.has(id));
      for (const { c } of active) {
        if (items.has(c.id)) continue;
        const i = spare.findIndex(([, item]) => item.take === c.take);
        if (i < 0) {
          items.set(c.id, create(c.take));
          continue;
        }
        const [[id, item]] = spare.splice(i, 1);
        items.delete(id);
        items.set(c.id, item);
      }
      for (const { c } of next)
        if (!items.has(c.id)) items.set(c.id, create(c.take));
      for (const [id, item] of spare) {
        discard(item);
        items.delete(id);
      }
    },
    /** 始まる前のクリップを、切れ目で開始位置に着くように動かす。 */
    prepare(c: Clip, wait: number, playing: boolean, now: number) {
      const item = items.get(c.id)!,
        { video } = item,
        to = c.start - Math.min(LEAD, wait) * c.speed,
        run = playing && wait <= LEAD && to >= 0;
      if (video.readyState < 1) return;
      video.volume = 0;
      video.playbackRate = c.speed;
      if (run) {
        start(item, now);
        // 起動の遅れを、音を出さないうちに再生速度で取り戻す。
        const late = c.start + EARLY - wait * c.speed - video.currentTime;
        video.playbackRate =
          c.speed * Math.min(2, Math.max(0.5, 1 + late / c.speed / wait));
        // 一度も描かない動画は、絵が古いまま更新されない。
        if (video.videoWidth) warm.drawImage(video, 0, 0, 1, 1);
        return;
      }
      video.pause();
      item.waiting = undefined;
      const target = clamp(video, Math.max(0, to));
      if (!video.seeking && Math.abs(video.currentTime - target) > 0.0001)
        video.currentTime = target;
    },
    /** 再生中のクリップを時計に合わせ、表示する絵を返す。 */
    sync(
      { c, time }: Layer,
      volume: number,
      playing: boolean,
      now: number,
    ): CanvasImageSource | undefined {
      const item = items.get(c.id)!,
        { video } = item;
      if (!playing) {
        video.pause();
        item.waiting = undefined;
      }
      if (video.readyState < 1) {
        if (playing) item.waiting ??= { from: 0, since: now };
        return;
      }
      video.playbackRate = c.speed;
      video.volume = volume;
      const target = clamp(video, time);
      if (
        !video.seeking &&
        Math.abs(video.currentTime - target) > (playing ? DRIFT : 0.0001)
      ) {
        seek(item, target);
        if (playing) item.waiting = { from: target, since: now };
      }
      if (playing) start(item, now);
      if (
        item.waiting &&
        !video.seeking &&
        (video.ended || video.currentTime > item.waiting.from)
      )
        item.waiting = undefined;
      return !video.seeking && video.readyState >= 2 ? video : item.held;
    },
    /** 動き出していない動画があり、時計を止めて待つべきか。 */
    waiting: (active: Layer[], now: number) =>
      active.some(({ c }) => {
        const since = items.get(c.id)?.waiting?.since;
        return since !== undefined && now - since < PATIENCE;
      }),
  };
}
