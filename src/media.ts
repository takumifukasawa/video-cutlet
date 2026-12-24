import { translate } from "./preferences";
import {
  Output,
  Mp4OutputFormat,
  BufferTarget,
  AudioBufferSource,
  EncodedAudioPacketSource,
  NullTarget,
  CanvasSource,
  canEncodeAudio,
  Input,
  BlobSource,
  ALL_FORMATS,
  CanvasSink,
} from "mediabunny";
import { canvas, draw, prepare } from "./draw";
import { type Tap } from "./adMode";
import {
  asset,
  clamp,
  movie,
  length,
  frameSize,
  layersAt,
  type Clip,
  type Take,
  take,
  total,
  type Project,
  type Point,
  uid,
  notice,
} from "./model";
import { base, file, save } from "./storage";
import { takeAudio } from "./takeAudio";
export async function encoder(
  el: HTMLCanvasElement,
  fps: number,
  live: boolean,
) {
  const target = new BufferTarget(),
    out = new Output({ format: new Mp4OutputFormat(), target });
  // On macOS the hardware encoder can stall with six frames in flight at 1600×2000.
  const video = new CanvasSource(el, {
    codec: "avc",
    ...(live ? { hardwareAcceleration: "prefer-software" as const } : {}),
    bitrate: Math.round(el.width * el.height * fps * (live ? 0.15 : 0.12)),
    keyFrameInterval: live ? 0.5 : 2,
    latencyMode: live ? "realtime" : "quality",
  });
  const codec = (await canEncodeAudio("aac")) ? "aac" : "opus";
  const audio = new EncodedAudioPacketSource(codec);
  out.addVideoTrack(video, { frameRate: fps });
  out.addAudioTrack(audio);
  await out.start();
  return {
    video,
    async finish(buffer: AudioBuffer) {
      // Preserve encoder priming timestamps, but keep AAC padding out of the movie duration.
      const stage = new Output({
        format: new Mp4OutputFormat(),
        target: new NullTarget(),
      });
      let pending = Promise.resolve();
      const source = new AudioBufferSource({
        codec,
        bitrate: 192000,
        onEncodedPacket(packet, meta) {
          if (packet.timestamp >= buffer.duration) return;
          const duration = Math.min(
            packet.duration,
            buffer.duration - packet.timestamp,
          );
          pending = pending.then(() =>
            audio.add(packet.clone({ duration }), meta),
          );
        },
      });
      stage.addAudioTrack(source);
      await stage.start();
      await source.add(buffer);
      await stage.finalize();
      await pending;
      await out.finalize();
      return new Blob([target.buffer!], { type: "video/mp4" });
    },
  };
}
const installed = new WeakMap<AudioContext, Promise<void>>();
type Chunk = {
  t: number;
  l: Float32Array<ArrayBuffer>;
  r: Float32Array<ArrayBuffer>;
};
async function listen(
  win: Window,
  { context: ctx, output }: Tap,
  start: number,
) {
  if (!installed.has(ctx))
    installed.set(ctx, ctx.audioWorklet.addModule(base + "audio.js"));
  await installed.get(ctx);
  const node = new AudioWorkletNode(ctx, "cutlet"),
    mute = ctx.createGain();
  mute.gain.value = 0;
  const stamp = ctx.getOutputTimestamp();
  const offset = stamp.performanceTime
    ? (win.performance.timeOrigin -
        performance.timeOrigin +
        stamp.performanceTime -
        start) /
        1000 -
      (stamp.contextTime ?? 0)
    : (performance.now() - start) / 1000 - ctx.currentTime;
  const chunks: Chunk[] = [];
  let done: () => void;
  const flushed = new Promise<void>((r) => (done = r));
  node.port.onmessage = (e) => (e.data ? chunks.push(e.data) : done());
  output.connect(node).connect(mute);
  Reflect.apply(AudioNode.prototype.connect, mute, [ctx.destination]);
  return async (duration: number) => {
    node.port.postMessage("stop");
    await Promise.race([flushed, new Promise((r) => setTimeout(r, 150))]);
    output.disconnect(node);
    node.disconnect();
    mute.disconnect();
    node.port.close();
    const buffer = silence(duration, ctx.sampleRate);
    for (const { t, l, r } of chunks) {
      const i = Math.round((t + offset) * ctx.sampleRate);
      if (i < buffer.length && i + l.length > 0)
        [l, r].forEach((a, ch) =>
          buffer.copyToChannel(a.subarray(Math.max(0, -i)), ch, Math.max(0, i)),
        );
    }
    return buffer;
  };
}
const silence = (seconds: number, sampleRate = 48000) =>
  new AudioBuffer({
    length: Math.max(1, Math.round(seconds * sampleRate)),
    sampleRate,
    numberOfChannels: 2,
  });
export async function recording(
  el: HTMLCanvasElement,
  fps: number,
  win: Window,
) {
  const enc = await encoder(el, fps, true);
  let start = -1,
    last = -1,
    submitted = -1,
    dropped = 0,
    thumb = "",
    error: unknown;
  const queue = new Set<Promise<void>>(),
    points: Point[] = [];
  let sound: ReturnType<typeof listen> | undefined;
  return {
    points,
    frame(point?: Point) {
      const now = performance.now();
      if (start < 0) start = now;
      const t = (now - start) / 1000,
        n = Math.round(t * fps);
      const tap = win.__adAudio ?? win.__tap;
      if (!sound && tap?.context.state === "running")
        sound = listen(win, tap, start).catch((e) => {
          notice(e);
          return async (d) => silence(d);
        });
      if (n === last) return t;
      last = n;
      if (point) points.push({ ...point, t: n / fps });
      if (queue.size >= 6) {
        dropped++;
        return t;
      }
      submitted = n;
      const job = enc.video
        .add(n / fps, 1 / fps)
        .catch((e) => {
          error = e;
        })
        .finally(() => queue.delete(job));
      queue.add(job);
      if (!thumb) {
        const small = canvas(160, Math.round((160 * el.height) / el.width));
        small.getContext("2d")!.drawImage(el, 0, 0, small.width, small.height);
        thumb = small.toDataURL("image/jpeg");
      }
      return t;
    },
    async stop() {
      if (last < 0)
        throw Error(
          translate("録画できるフレームがありません", "No frames to record"),
        );
      const duration = (last + 1) / fps,
        id = uid(),
        created = Date.now();
      const buffer = sound ? await (await sound)(duration) : silence(duration);
      await Promise.all(queue);
      if (error) throw error;
      if (last > submitted) await enc.video.add(last / fps, 1 / fps);
      await save(movie(id), await enc.finish(buffer));
      return {
        take: {
          duration,
          id,
          created,
          name: "Take " + new Date(created).toLocaleTimeString("ja-JP"),
          points,
          thumb,
          width: el.width,
          height: el.height,
        },
        dropped,
      };
    },
  };
}
export function gain(b: Project["bgm"], t: number, d: number) {
  return (
    b.volume *
    clamp(
      Math.min(
        b.fadeIn ? t / b.fadeIn : 1,
        b.fadeOut ? (d - t) / b.fadeOut : 1,
      ),
    )
  );
}
async function mix(p: Project, d: number) {
  const ctx = new OfflineAudioContext(2, Math.ceil(d * 48000), 48000);
  const volume = ctx.createGain();
  volume.gain.value = p.gameVolume;
  volume.connect(ctx.destination);
  const heard = p.clips.filter(
      (c) => !c.muted && !take(c.take).silent && c.volume,
    ),
    sounds = new Map<string, Awaited<ReturnType<typeof takeAudio>>>();
  for (const c of heard) {
    if (!sounds.has(c.take)) {
      const same = heard.filter((other) => other.take === c.take);
      sounds.set(
        c.take,
        await takeAudio(
          ctx,
          await (await fetch(file(movie(c.take)))).blob(),
          Math.min(...same.map((other) => other.start)),
          Math.max(...same.map((other) => other.end)),
        ),
      );
    }
    const sound = sounds.get(c.take);
    if (!sound) continue;
    const src = ctx.createBufferSource();
    src.buffer = sound.buffer;
    src.playbackRate.value = c.speed;
    const g = ctx.createGain();
    g.gain.value = c.volume;
    src.connect(g).connect(take(c.take).audioOnly ? ctx.destination : volume);
    src.start(c.at, c.start - sound.start);
    src.stop(c.at + length(c));
  }
  const b = p.bgm;
  if (b.asset) {
    const src = ctx.createBufferSource(),
      g = ctx.createGain();
    src.buffer = await ctx.decodeAudioData(
      await (await fetch(asset(b.asset))).arrayBuffer(),
    );
    src.loop = b.loop;
    src.connect(g).connect(ctx.destination);
    const peak =
      b.fadeIn + b.fadeOut > d
        ? (d * b.fadeIn) / (b.fadeIn + b.fadeOut)
        : b.fadeIn;
    g.gain.setValueAtTime(gain(b, 0, d), 0);
    for (const a of [peak, Math.max(peak, d - b.fadeOut), d])
      g.gain.linearRampToValueAtTime(gain(b, a, d), a);
    src.start(0, b.loop ? b.offset % src.buffer!.duration : b.offset);
  }
  return ctx.startRendering();
}

export async function importMedia(f: File): Promise<Take> {
  const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack(),
      audio = await input.getPrimaryAudioTrack(),
      duration = await input.computeDuration();
    if (
      (!video && !audio) ||
      !(duration > 0) ||
      !Number.isFinite(duration) ||
      (video && !(await video.canDecode()))
    )
      throw Error(
        f.name + " — " + translate("読み込めない形式です", "Unsupported media"),
      );
    const id = uid();
    let thumb = "";
    if (video) {
      const first = await new CanvasSink(video, { width: 160 }).getCanvas(
        await video.getFirstTimestamp(),
      );
      if (first) {
        const el = canvas(first.canvas.width, first.canvas.height);
        el.getContext("2d")!.drawImage(first.canvas, 0, 0);
        thumb = el.toDataURL();
      }
    }
    await save("takes/" + id + (video ? ".mp4" : ".audio"), f);
    return {
      id,
      name: f.name,
      created: Date.now(),
      duration,
      width: video?.displayWidth ?? 0,
      height: video?.displayHeight ?? 0,
      points: [],
      thumb,
      audioOnly: !video,
      silent: !audio,
      imported: true,
    };
  } finally {
    input.dispose();
  }
}

async function* framesFor(
  c: Clip,
  fps: number,
  count: number,
  blob: Promise<Blob>,
) {
  const input = new Input({
    source: new BlobSource(await blob),
    formats: ALL_FORMATS,
  });
  try {
    const track = (await input.getPrimaryVideoTrack())!,
      origin = await track.getFirstTimestamp();
    function* times() {
      for (
        let n = Math.floor(c.at * fps);
        n < count && n / fps < c.at + length(c);
        n++
      ) {
        if (n / fps >= c.at)
          yield origin + c.start + (n / fps - c.at) * c.speed;
      }
    }
    let last: CanvasImageSource | undefined;
    for await (const frame of new CanvasSink(track).canvasesAtTimestamps(
      times(),
    )) {
      last = frame?.canvas ?? last;
      yield last;
    }
  } finally {
    input.dispose();
  }
}
export async function exportMovie(
  p: Project,
  name: string,
  progress: (n: number) => void,
) {
  const [w, h] = frameSize(p),
    { scale, fps, visual } = p,
    d = total(p.clips);
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  const out = canvas(even(w), even(h)),
    enc = await encoder(out, fps, false);
  await prepare(visual);
  const count = Math.ceil(d * fps - 1e-7),
    streams = new Map<string, ReturnType<typeof framesFor>>(),
    files = new Map<string, Promise<Blob>>();
  try {
    for (let n = 0; n < count; n++) {
      const t = n / fps,
        active = layersAt(t, p.clips),
        frames = [];
      for (const { c, time } of active) {
        const info = take(c.take);
        if (c.hidden || info.audioOnly || !c.opacity) continue;
        if (!files.has(c.take))
          files.set(
            c.take,
            fetch(file(movie(c.take))).then((r) => r.blob()),
          );
        if (!streams.has(c.id))
          streams.set(c.id, framesFor(c, fps, count, files.get(c.take)!));
        const stream = streams.get(c.id)!;
        const { value: source } = await stream.next();
        if (source)
          frames.push({
            ...info,
            time,
            source,
            opacity: c.opacity,
            transform: c.transform,
          });
      }
      draw(out, frames, visual, t, scale);
      await enc.video.add(t, 1 / fps);
      for (const { c } of active)
        if ((n + 1) / fps >= c.at + length(c)) {
          await streams.get(c.id)?.return(undefined);
          streams.delete(c.id);
        }
      progress(Math.floor(((n + 1) / count) * 95));
    }
  } finally {
    for (const stream of streams.values()) await stream.return(undefined);
  }
  const blob = await enc.finish(await mix(p, d));
  return {
    href: URL.createObjectURL(blob),
    download:
      "ad-" +
      name +
      "-" +
      out.width +
      "x" +
      out.height +
      "-" +
      new Date().toISOString().replaceAll(":", "-") +
      ".mp4",
  };
}
