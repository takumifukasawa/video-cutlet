import { LayerTransform } from "./LayerTransform";
import { dragItem } from "./itemDrag";
import { SnapGuides } from "./SnapGuides";
import { noLines } from "./transformSnap";
import { translate } from "./preferences";
import { useEffect, useRef, useState } from "react";
import { draw, prepare, canvas } from "./draw";
import { recording, gain } from "./media";
import {
  active,
  add,
  asset,
  change,
  clamp,
  config,
  db,
  frameSize,
  layersAt,
  movie,
  notice,
  persist,
  project,
  render,
  sizes,
  take,
  total,
  ui,
  type Point,
} from "./model";
import { file } from "./storage";
import type { Param, Value } from "./adMode";
import { keys } from "./keys";
let rec: Awaited<ReturnType<typeof recording>> | undefined;
let raw: HTMLCanvasElement | undefined,
  game: Window | null = null;
export function setParam(p: Param, v: Value) {
  change(() => {
    db.settings.gameParams[p.key] = v;
    if (p.reload) ui.reload++;
    else game?.__adParams?.set(p.key, v);
  }, p.key);
}
export async function toggle() {
  if (ui.busy && !rec) return;
  try {
    if (rec) {
      ui.busy = translate("保存中", "Saving");
      const current = rec;
      rec = undefined;
      render();
      const result = await current.stop();
      db.takes.unshift(result.take);
      if (db.settings.autoAdd) change(() => add(result.take));
      await persist();
      notice(
        translate("保存しました ・ ", "Saved · ") +
          result.take.duration.toFixed(2) +
          translate(" 秒 ・ ", " s · ") +
          result.dropped +
          translate(" コマ落ち", " dropped frames"),
      );
    } else {
      if (!raw || !game)
        return notice(translate("ゲームを読み込み中です", "Loading game"));
      ui.placing = false;
      ui.busy = translate("準備中", "Preparing");
      render();
      rec = await recording(raw, db.settings.fps, game);
      ui.busy = translate("録画中", "Recording");
    }
  } catch (e) {
    notice(e);
  } finally {
    if (!rec) ui.busy = "";
    render();
  }
}
function url() {
  const s = db.settings,
    u = new URL(config.path, location.origin);
  new URLSearchParams(s.params).forEach((v, k) => u.searchParams.set(k, v));
  if (config.stage) u.searchParams.set(config.stage, String(s.stage));
  u.searchParams.set("admode", "1");
  for (const [k, v] of Object.entries(s.gameParams))
    u.searchParams.set(k, String(typeof v === "boolean" ? +v : v));
  return u.href;
}
function previewLayers(duration: number) {
  return layersAt(ui.time === duration ? duration - 1e-8 : ui.time);
}
export function Preview({
  params,
  info,
}: {
  params: (p: Param[]) => void;
  info: (s: string) => void;
}) {
  const out = useRef<HTMLCanvasElement>(null),
    frame = useRef<HTMLIFrameElement>(null),
    area = useRef<HTMLDivElement>(null);
  const boxes = useRef<ReturnType<typeof draw>>([]);
  const [ratio, setRatio] = useState(1),
    [space, setSpace] = useState([0, 0]),
    [guides, setGuides] = useState(noLines);
  const s = db.settings,
    v = project().visual;
  const [w, h] = db.edit ? frameSize() : sizes[s.aspect];
  const scale = space[0]
    ? Math.min((space[0] - 48) / w, (space[1] - 48) / h)
    : 0.25;
  const [x, y, a, b] = v.game,
    gw = Math.round((w * a) / 2) * 2,
    gh = Math.round((h * b) / 2) * 2;
  const style = JSON.stringify(v.items);
  useEffect(() => {
    prepare(project().visual).catch(notice);
  }, [style]);
  useEffect(() => {
    const el = area.current!;
    const o = new ResizeObserver(() =>
      setSpace([el.clientWidth, el.clientHeight]),
    );
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (db.edit) return;
    const f = frame.current!;
    let raf = 0,
      timer = 0,
      tries = 0,
      win: Window | null = null,
      point: Point | undefined;
    const controller = new AbortController(),
      signal = controller.signal;
    params([]);
    info(translate("接続中…", "Connecting…"));
    function loaded() {
      try {
        const child = f.contentWindow!;
        win = child;
        const doc = child.document;
        if (doc.URL === "about:blank") return;
        const css = doc.createElement("style");
        css.textContent = "*{cursor:none!important}";
        doc.head.append(css);
        child.addEventListener("keydown", keys, { signal });
        function pointer(e: PointerEvent) {
          point = {
            t: performance.now() / 1000,
            x: e.clientX / child.innerWidth,
            y: e.clientY / child.innerHeight,
            down: !!e.buttons,
          };
        }
        for (const k of [
          "pointermove",
          "pointerdown",
          "pointerup",
          "pointercancel",
        ] as const)
          child.addEventListener(k, pointer, { capture: true, signal });
        function find() {
          const src = doc.querySelector<HTMLCanvasElement>(config.selector);
          if (!src || !src.width || !src.getBoundingClientRect().width) {
            if (++tries < 200) timer = window.setTimeout(find, 50);
            else info(translate("canvas が見つかりません", "Canvas not found"));
            return;
          }
          game = child;
          params(child.__adParams?.params ?? []);
          let last = "",
            lastUpdate = 0;
          const trail: Point[] = [];
          function tick() {
            const now = performance.now() / 1000,
              view = out.current!;
            const [, , wFrac, hFrac] = project().visual.game;
            const width = Math.round((view.width * wFrac) / 2) * 2,
              height = Math.round((view.height * hFrac) / 2) * 2;
            if (!raw || raw.width !== width || raw.height !== height)
              raw = canvas(width, height);
            const r = src!.getBoundingClientRect(),
              sx = width / child.innerWidth,
              sy = height / child.innerHeight;
            const ctx = raw.getContext("2d")!;
            ctx.fillStyle = "black";
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(
              src!,
              r.x * sx,
              r.y * sy,
              r.width * sx,
              r.height * sy,
            );
            if (now - lastUpdate > 0.3 && r.width && !ui.busy) {
              lastUpdate = now;
              const z = clamp(src!.width / r.width, 0.5, 4);
              setRatio((old) => (Math.abs(old - z) > 0.01 ? z : old));
              const msg =
                src!.width +
                "×" +
                src!.height +
                " → " +
                width +
                "×" +
                height +
                (src!.width < r.width * sx * 0.98 ||
                src!.height < r.height * sy * 0.98
                  ? translate(
                      "　粗いので拡大されます",
                      " · Low resolution, upscaling",
                    )
                  : "");
              if (msg !== last) {
                info(msg);
                last = msg;
              }
            }
            if (point && trail.at(-1) !== point) trail.push(point);
            if (trail.length > 200) trail.shift();
            const t = rec?.frame(point) ?? now;
            boxes.current = draw(
              view,
              [
                {
                  source: raw,
                  width,
                  height,
                  opacity: 1,
                  transform: project().visual,
                  time: t,
                  points: rec?.points ?? trail,
                },
              ],
              project().visual,
              t,
              1,
              ui.placing,
            );
            raf = child.requestAnimationFrame(tick);
          }
          raf = child.requestAnimationFrame(tick);
        }
        find();
      } catch (e) {
        notice(e);
        info(translate("接続に失敗しました", "Connection failed"));
      }
    }
    f.onload = loaded;
    f.src = url();
    return () => {
      controller.abort();
      clearTimeout(timer);
      win?.cancelAnimationFrame(raf);
      f.onload = null;
      f.blur();
      window.focus();
      f.src = "about:blank";
      game = null;
      raw = undefined;
    };
  }, [db.edit, ui.reload, s.stage]);
  useEffect(() => {
    if (!db.edit) return;
    return playback(out.current!, (b) => (boxes.current = b));
  }, [db.edit, active().id]);
  return (
    <div className="area" ref={area}>
      <div className="screen" style={{ width: w * scale, height: h * scale }}>
        <canvas
          ref={out}
          width={w}
          height={h}
          onPointerDown={(e) => {
            if (!ui.placing) return;
            const px = e.nativeEvent.offsetX / scale,
              py = e.nativeEvent.offsetY / scale;
            const box = [...boxes.current]
              .reverse()
              .find(
                (i) =>
                  px >= i.x && px <= i.x + i.w && py >= i.y && py <= i.y + i.h,
              );
            const item = v.items.find((i) => i.id === box?.id);
            if (!item) return;
            ui.selected = item.id;
            render();
            dragItem(
              e.currentTarget,
              e,
              item,
              boxes.current,
              [w, h],
              scale,
              setGuides,
            );
          }}
        />
        {ui.placing && <SnapGuides lines={guides} />}
        {db.edit && !ui.placing && !ui.playing && !ui.busy && (
          <LayerTransform
            key={active().id}
            layers={previewLayers(total())
              .filter(
                ({ c }) =>
                  !c.hidden &&
                  !c.locked &&
                  c.opacity > 0 &&
                  !take(c.take).audioOnly,
              )
              .map(({ c }) => ({ id: c.id, value: c.transform }))}
            selected={ui.clip}
            onSelect={(id) => {
              ui.clip = id;
              render();
            }}
            width={w * scale}
            height={h * scale}
            margin={[(space[0] - w * scale) / 2, (space[1] - h * scale) / 2]}
            labels={{
              move: translate("動画を移動", "Move video"),
              scale: translate("拡大縮小", "Scale video"),
              rotate: translate("回転", "Rotate video"),
            }}
            onChange={(id, next) =>
              change(() => {
                const c = project().clips.find((c) => c.id === id);
                if (c) c.transform = next;
              }, "video-transform-" + id)
            }
          />
        )}
        {!db.edit && (
          <iframe
            title={translate("ゲーム", "Game")}
            ref={frame}
            allow="autoplay"
            style={{
              left: (x + a / 2) * w * scale - gw / ratio / 2,
              top: (y + b / 2) * h * scale - gh / ratio / 2,
              width: gw / ratio,
              height: gh / ratio,
              transformOrigin: "center",
              transform: `rotate(${v.rotation}deg) scale(${scale * ratio * v.zoom})`,
              pointerEvents: ui.placing ? "none" : "auto",
            }}
          />
        )}
      </div>
    </div>
  );
}
function playback(
  out: HTMLCanvasElement,
  boxes: (b: ReturnType<typeof draw>) => void,
) {
  const videos = new Map<string, HTMLVideoElement>(),
    music = new Audio();
  let raf = 0,
    last = 0,
    song = "";
  function tick() {
    raf = requestAnimationFrame(tick);
    const p = project(),
      b = p.bgm,
      d = total(),
      now = performance.now();
    if (!ui.playing || ui.busy || !d) {
      last = 0;
      music.pause();
      videos.forEach((v) => v.pause());
    }
    if (ui.busy) return;
    if (!d) ui.playing = false;
    if (ui.playing && last) {
      ui.time = Math.min(d, ui.time + (now - last) / 1000);
      if (ui.time >= d) {
        ui.playing = false;
        music.pause();
      }
      render();
    }
    last = ui.playing ? now : 0;
    const active = previewLayers(d);
    for (const [id, v] of videos)
      if (!active.some(({ c }) => c.id === id)) {
        v.pause();
        v.onerror = null;
        v.removeAttribute("src");
        v.load();
        videos.delete(id);
      }
    const frames = [];
    for (const { c, time } of active) {
      const info = take(c.take);
      let video = videos.get(c.id);
      if (!video) {
        video = document.createElement("video");
        video.preload = "auto";
        video.onerror = () => notice(video?.error?.message);
        video.src = file(movie(c.take));
        video.preservesPitch = false;
        videos.set(c.id, video);
      }
      if (!ui.playing) video.pause();
      if (video.readyState < 1) continue;
      video.playbackRate = c.speed;
      video.volume = c.muted
        ? 0
        : c.volume * (info.audioOnly ? 1 : p.gameVolume);
      const target = Math.min(time, Math.max(0, video.duration - 0.001));
      if (
        !video.seeking &&
        Math.abs(video.currentTime - target) > (ui.playing ? 0.08 : 0.0001)
      )
        video.currentTime = target;
      if (ui.playing && video.paused && !video.ended)
        void video.play().catch(() => {});
      if (!c.hidden && !info.audioOnly && c.opacity && video.readyState >= 2)
        frames.push({
          ...info,
          source: video,
          time,
          opacity: c.opacity,
          transform: c.transform,
        });
    }
    if (song !== b.asset) {
      music.pause();
      song = b.asset;
      if (song) music.src = asset(song);
    }
    if (ui.playing) {
      if (song && music.duration) {
        music.loop = b.loop;
        music.volume = gain(b, ui.time, d);
        const t = b.loop
          ? (b.offset + ui.time) % music.duration
          : b.offset + ui.time;
        if (t < music.duration) {
          if (Math.abs(music.currentTime - t) > 0.08) music.currentTime = t;
          if (music.paused) void music.play().catch(() => {});
        } else music.pause();
      }
    }
    boxes(draw(out, frames, p.visual, ui.time, 1, ui.placing));
  }
  tick();
  return () => {
    cancelAnimationFrame(raf);
    music.pause();
    videos.forEach((v) => v.pause());
  };
}
