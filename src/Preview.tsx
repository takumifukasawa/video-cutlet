import { Transform } from "./Transform";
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
  locate,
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
    [scale, setScale] = useState(0.25);
  const s = db.settings,
    v = project().visual;
  const first = db.edit ? take(project().clips[0]?.take) : null;
  const [w, h] = first ? [first.width, first.height] : sizes[s.aspect];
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
      setScale(Math.min((el.clientWidth - 48) / w, (el.clientHeight - 48) / h)),
    );
    o.observe(el);
    return () => o.disconnect();
  }, [w, h]);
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
              raw,
              width,
              height,
              project().visual,
              t,
              rec?.points ?? trail,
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
            const { x, y } = item,
              el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            el.onpointermove = (m) => {
              if (el.hasPointerCapture(m.pointerId))
                change(() => {
                  item.x = clamp(x + (m.clientX - e.clientX) / scale / w);
                  item.y = clamp(y + (m.clientY - e.clientY) / scale / h);
                }, "drag");
            };
          }}
        />
        {db.edit && first && !ui.placing && !ui.playing && !ui.busy && (
          <Transform
            key={active().id}
            value={v}
            width={w * scale}
            height={h * scale}
            labels={{
              move: translate("動画を移動", "Move video"),
              scale: translate("拡大縮小", "Scale video"),
              rotate: translate("回転", "Rotate video"),
            }}
            onChange={(next) =>
              change(() => Object.assign(v, next), "video-transform")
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
  let current: HTMLVideoElement | undefined,
    raf = 0,
    last = -1,
    clip = "",
    wasPlaying = false,
    song = "",
    expected = 0;
  function tick() {
    raf = requestAnimationFrame(tick);
    const p = project(),
      b = p.bgm,
      d = total();
    if (!ui.playing) {
      current?.pause();
      music.pause();
    }
    if (ui.busy) return;
    if (!d) {
      boxes([]);
      last = -1;
      wasPlaying = false;
      out.getContext("2d")!.clearRect(0, 0, out.width, out.height);
      ui.playing = false;
      return;
    }
    if (ui.playing && wasPlaying && current && !current.seeking) {
      const prev = locate(ui.time);
      if (prev && prev.c.id === clip) {
        ui.time = Math.min(
          d,
          prev.offset +
            ((current.ended ? prev.c.end : current.currentTime) -
              prev.c.start) /
              prev.c.speed,
        );
        if (ui.time >= d) {
          ui.time = d;
          ui.playing = false;
          current.pause();
          music.pause();
        }
        render();
      }
    }
    const { c, time } = locate(ui.time)!;
    if (!videos.has(c.take)) {
      const video = document.createElement("video");
      video.src = file(movie(c.take));
      video.preservesPitch = false;
      videos.set(c.take, video);
    }
    const video = videos.get(c.take)!;
    if (current !== video) {
      current?.pause();
      current = video;
      last = -1;
    }
    if (video.readyState < 1) return;
    video.playbackRate = Math.max(0.0625, c.speed);
    video.volume = p.gameVolume;
    if (
      last < 0 ||
      (!ui.playing && time !== last) ||
      (!wasPlaying && ui.playing) ||
      clip !== c.id ||
      Math.abs(time - expected) > 0.15
    ) {
      if (
        (!ui.playing ||
          video.ended ||
          Math.abs(video.currentTime - time) > 0.02) &&
        (!ui.playing || !video.seeking)
      )
        video.currentTime = Math.min(time, Math.max(0, video.duration - 0.001));
    }
    last = time;
    expected = time;
    clip = c.id;
    if (song !== b.asset) {
      music.pause();
      song = b.asset;
      if (song) music.src = asset(song);
    }
    if (video.seeking || video.readyState < 2) {
      wasPlaying = false;
      music.pause();
      return;
    }
    wasPlaying = ui.playing;
    if (ui.playing) {
      if (video.paused && !video.ended) void video.play().catch(() => {});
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
    const info = take(c.take);
    boxes(
      draw(
        out,
        video,
        info.width,
        info.height,
        p.visual,
        time,
        info.points,
        1,
        ui.placing,
      ),
    );
  }
  tick();
  return () => {
    cancelAnimationFrame(raf);
    music.pause();
    videos.forEach((v) => v.pause());
  };
}
