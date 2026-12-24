import {
  ALL_FORMATS,
  AudioBufferSink,
  UrlSource,
  EncodedPacketSink,
  Input,
  type InputAudioTrack,
} from "mediabunny";

/** 保存した素材を、必要な範囲だけ読む。 */
export const mediaSource = (url: string) =>
  new UrlSource(new URL(url, location.href), {
    getRetryDelay: (attempts) => (attempts < 3 ? 0.5 : null),
  });
// 時刻の丸めで生じる重なりや隙間（秒）。これより小さければ前の音に続けて置き、雑音を防ぐ。
const JITTER = 0.01;
// 1 パケットのサンプル数が一定の形式と、取りうるサンプル数。
const FRAMES: Partial<Record<string, number[]>> = {
  aac: [960, 1024, 2048],
  mp3: [576, 1152],
};

/** 次の音を置くサンプル位置。next は前の音の終わり、at は素材に記録された時刻から求めた位置。 */
export function nextSample(next: number | null, at: number, rate: number) {
  return next !== null && Math.abs(at - next) <= JITTER * rate ? next : at;
}

/** パケットの時刻の列を、途切れずに続く区間に分ける。frame は 1 パケットの長さ（秒）。 */
export function splitRuns(times: number[], frame: number) {
  const runs: { first: number; count: number }[] = [];
  times.forEach((t, i) => {
    const run = runs.at(-1);
    if (run && Math.abs(t - times[run.first] - run.count * frame) <= JITTER)
      run.count++;
    else runs.push({ first: i, count: 1 });
  });
  return runs;
}

/** 記録された間隔に最も近い、1 パケットの長さ（秒）。 */
export function frameLength(times: number[], frames: number[], rate: number) {
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  const middle = gaps.sort((a, b) => a - b)[gaps.length >> 1] ?? 0;
  return frames
    .map((n) => n / rate)
    .reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
}

/** origin を 0 秒として、from 秒から to 秒までの音を元の時刻どおりに並べる。 */
async function collect(
  track: InputAudioTrack,
  origin: number,
  from: number,
  to: number,
) {
  let out: AudioBuffer | undefined;
  const sink = new AudioBufferSink(track);
  // デコード後の標本化周波数は、素材に記録された値と異なることがある。
  function put(buffer: AudioBuffer, at: number) {
    out ??= new AudioBuffer({
      length: Math.max(1, Math.ceil((to - from) * buffer.sampleRate)),
      sampleRate: buffer.sampleRate,
      numberOfChannels: buffer.numberOfChannels,
    });
    if (at + buffer.length <= 0 || at >= out.length) return;
    for (let ch = 0; ch < out.numberOfChannels; ch++)
      out.copyToChannel(
        buffer
          .getChannelData(Math.min(ch, buffer.numberOfChannels - 1))
          .subarray(Math.max(0, -at)),
        ch,
        Math.max(0, at),
      );
  }
  const sample = (t: number, rate: number) =>
    Math.round((t - origin - from) * rate);
  // 圧縮音声は直前の音からの続きで復元されるため、少し手前から読む。
  const start = origin + from - 0.1,
    end = origin + to,
    frames = track.codec && FRAMES[track.codec];
  if (!frames) {
    let next: number | null = null;
    for await (const { buffer, timestamp } of sink.buffers(start, end)) {
      const rate = buffer.sampleRate,
        at = nextSample(next, sample(timestamp, rate), rate);
      put(buffer, at);
      next = at + buffer.length;
    }
    return out;
  }
  // Chrome の AAC デコーダーは、途中に隙間があっても続いた時刻を返す。区間ごとに分けて読む。
  const packets = new EncodedPacketSink(track),
    times: number[] = [];
  for await (const packet of packets.packets(
    (await packets.getPacket(start)) ?? undefined,
    undefined,
    { metadataOnly: true },
  )) {
    if (packet.timestamp >= end) break;
    times.push(packet.timestamp);
  }
  const frame = frameLength(times, frames, track.sampleRate);
  for (const { first, count } of splitRuns(times, frame)) {
    // 区間の直前の 1 パケットも復元に使い、その音は捨てる。
    const lead = first ? 1 : 0;
    let done = -lead;
    for await (const { buffer } of sink.buffers(
      times[first - lead],
      times[first + count] ?? end,
    )) {
      const rate = buffer.sampleRate,
        size = Math.round(frame * rate),
        at = sample(times[first], rate) + Math.round(done * size);
      // 読み取りは次の区間に入ることがあるため、区間の外は切り落とす。
      const part = slice(
        buffer,
        Math.max(0, Math.round(-done * size)),
        Math.min(buffer.length, Math.round((count - done) * size)),
      );
      if (part) put(part.buffer, at + part.from);
      done += buffer.length / size;
      if (done >= count) break;
    }
  }
  return out;
}
function slice(buffer: AudioBuffer, from: number, to: number) {
  if (to <= from) return null;
  if (!from && to === buffer.length) return { buffer, from };
  const out = new AudioBuffer({
    length: to - from,
    sampleRate: buffer.sampleRate,
    numberOfChannels: buffer.numberOfChannels,
  });
  for (let ch = 0; ch < out.numberOfChannels; ch++)
    out.copyToChannel(buffer.getChannelData(ch).subarray(from, to), ch);
  return { buffer: out, from };
}

/** テイクの音声を範囲ごとに読む。時刻は takeAudio と同じ。WebCodecs で開けない形式なら null を返す。 */
export async function openTakeAudio(url: string) {
  const input = new Input({
    source: mediaSource(url),
    formats: ALL_FORMATS,
  });
  const close = () => input.dispose();
  try {
    const track = await input.getPrimaryAudioTrack(),
      video = await input.getPrimaryVideoTrack();
    if (track && (await track.canDecode())) {
      const origin = video ? await video.getFirstTimestamp() : 0;
      return {
        /** 範囲内に音が無ければ undefined を返す。 */
        read: (from: number, to: number) => collect(track, origin, from, to),
        close,
      };
    }
  } catch (error) {
    close();
    throw error;
  }
  close();
  return null;
}

/**
 * テイクの音声。時刻は書き出しの映像と同じく、最初の映像を 0 秒とする。
 * 範囲内に音が無ければ null を返す。decodeAudioData はサンプルを詰めて並べ、音声の開始の遅れと途中の隙間を失うため、開けない形式だけに使う。
 */
export async function takeAudio(
  ctx: BaseAudioContext,
  url: string,
  from: number,
  to: number,
): Promise<{ buffer: AudioBuffer; start: number } | null> {
  const sound = await openTakeAudio(url);
  if (sound)
    try {
      const buffer = await sound.read(from, to);
      return buffer ? { buffer, start: from } : null;
    } finally {
      sound.close();
    }
  return {
    buffer: await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()),
    start: 0,
  };
}
