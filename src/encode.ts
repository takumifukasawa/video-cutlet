import {
  AudioBufferSource,
  canEncodeAudio,
  canEncodeVideo,
  CanvasSource,
  Mp4OutputFormat,
  NullTarget,
  Output,
  type EncodedPacket,
} from "mediabunny";

/** 書き出しの映像のビットレートの上限（bps）。根拠は docs/decisions/0015-import-checks.md。 */
const MAX_BITRATE = 40_000_000;
export const exportBitrate = (width: number, height: number, fps: number) =>
  Math.min(MAX_BITRATE, Math.round(width * height * fps * 0.12));

/** 書き出しの映像の形式。H.264 で扱えない大きさのときだけ HEVC にする。使えるものが無ければ null。 */
export async function exportCodec(width: number, height: number, fps: number) {
  const options = {
    width,
    height,
    frameRate: fps,
    bitrate: exportBitrate(width, height, fps),
  };
  for (const codec of ["avc", "hevc"] as const)
    if (await canEncodeVideo(codec, options)) return codec;
  return null;
}
/** live は録画用の設定。 */
export function videoSource(
  el: HTMLCanvasElement,
  fps: number,
  live: boolean,
  codec: "avc" | "hevc" = "avc",
) {
  // On macOS the hardware encoder can stall with six frames in flight at 1600×2000.
  return new CanvasSource(el, {
    codec,
    ...(live ? { hardwareAcceleration: "prefer-software" as const } : {}),
    bitrate: live
      ? Math.round(el.width * el.height * fps * 0.15)
      : exportBitrate(el.width, el.height, fps),
    keyFrameInterval: live ? 0.5 : 2,
    latencyMode: live ? "realtime" : "quality",
  });
}
export const audioCodec = async () =>
  (await canEncodeAudio("aac")) ? ("aac" as const) : ("opus" as const);

export type AudioPacket = [EncodedPacket, EncodedAudioChunkMetadata?];
/** 音声だけを先に圧縮する。 */
export async function encodeAudio(
  buffer: AudioBuffer,
  codec: "aac" | "opus",
): Promise<AudioPacket[]> {
  // Preserve encoder priming timestamps, but keep AAC padding out of the movie duration.
  const stage = new Output({
    format: new Mp4OutputFormat(),
    target: new NullTarget(),
  });
  const packets: AudioPacket[] = [];
  const source = new AudioBufferSource({
    codec,
    bitrate: 192000,
    onEncodedPacket(packet, meta) {
      if (packet.timestamp >= buffer.duration) return;
      const duration = Math.min(
        packet.duration,
        buffer.duration - packet.timestamp,
      );
      packets.push([packet.clone({ duration }), meta]);
    },
  });
  stage.addAudioTrack(source);
  await stage.start();
  await source.add(buffer);
  await stage.finalize();
  return packets;
}
