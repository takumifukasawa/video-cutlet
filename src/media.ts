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
  MP4,
  CanvasSink,
} from "mediabunny";
import { canvas, draw, prepare } from "./draw";
import { type Tap } from "./adMode";
import {
  asset,
  clamp,
  movie,
  length,
  take,
  total,
  type Project,
  type Point,
  uid,
  notice,
} from "./model";
import { base, file, save } from "./storage";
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
  const buffers = new Map<string, AudioBuffer>();
  async function source(url: string) {
    if (!buffers.has(url))
      buffers.set(
        url,
        await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()),
      );
    const src = ctx.createBufferSource();
    src.buffer = buffers.get(url)!;
    return src;
  }
  let t = 0;
  const volume = ctx.createGain();
  volume.gain.value = p.gameVolume;
  volume.connect(ctx.destination);
  for (const c of p.clips) {
    const src = await source(file(movie(c.take)));
    src.playbackRate.value = c.speed;
    src.connect(volume);
    src.start(t, c.start);
    t += length(c);
    src.stop(t);
  }
  const b = p.bgm;
  if (b.asset) {
    const src = await source(asset(b.asset)),
      g = ctx.createGain();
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
export async function exportMovie(
  p: Project,
  name: string,
  progress: (n: number) => void,
) {
  const first = take(p.clips[0].take),
    { scale, fps, visual } = p,
    d = total(p.clips);
  const out = canvas(first.width * scale, first.height * scale),
    enc = await encoder(out, fps, false);
  await prepare(visual);
  let offset = 0,
    n = 0;
  const count = Math.ceil(d * fps - 1e-7);
  for (const c of p.clips) {
    const input = new Input({
      source: new BlobSource(await (await fetch(file(movie(c.take)))).blob()),
      formats: [MP4],
    });
    try {
      const track = (await input.getPrimaryVideoTrack())!,
        sink = new CanvasSink(track),
        origin = await track.getFirstTimestamp();
      const times: number[] = [];
      for (let k = n; k < count && k / fps < offset + length(c) - 1e-9; k++)
        times.push(origin + c.start + (k / fps - offset) * c.speed);
      let previous: CanvasImageSource | undefined;
      for await (const frame of sink.canvasesAtTimestamps(times)) {
        const src = frame?.canvas ?? previous;
        if (src) {
          previous = src;
          const info = take(c.take);
          draw(
            out,
            src,
            info.width,
            info.height,
            visual,
            c.start + (n / fps - offset) * c.speed,
            info.points,
            scale,
          );
        }
        await enc.video.add(n / fps, 1 / fps);
        progress(Math.floor((++n / count) * 95));
      }
      offset += length(c);
    } finally {
      input.dispose();
    }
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
