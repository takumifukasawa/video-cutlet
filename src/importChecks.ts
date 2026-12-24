import {
  ALL_FORMATS,
  AudioBufferSink,
  BlobSource,
  CanvasSink,
  EncodedPacketSink,
  Input,
  type InputAudioTrack,
  type InputVideoTrack,
} from "mediabunny";
import { peakRate } from "./frameRate";
import { translate } from "./preferences";

/** video 要素の準備を待つ上限（ミリ秒）。 */
const PATIENCE = 20000;
/** fps を調べる範囲（秒）。 */
const SAMPLE = 60;

const convertVideo = () =>
  translate(
    "映像が H.264、音声が AAC の MP4 に変換してから読み込んでください。",
    "Convert it to an MP4 with H.264 video and AAC audio, then import it again.",
  );
const convertAudio = () =>
  translate(
    "WAV か MP3 に変換してから読み込んでください。",
    "Convert it to WAV or MP3, then import it again.",
  );
const codecName = ({ codec, internalCodecId: id }: InputVideoTrack) =>
  codec ?? (typeof id === "string" ? id : translate("不明", "unknown"));

/** プレビューと同じ video 要素で、最初の絵か音まで用意できるか。 */
function playable(f: File, video: boolean) {
  return new Promise<"ok" | "failed" | "timeout">((resolve) => {
    // 保存後の配信と同じ種類として渡す。
    const url = URL.createObjectURL(
        f.slice(0, f.size, video ? "video/mp4" : ""),
      ),
      el = document.createElement("video"),
      timer = setTimeout(() => finish("timeout"), PATIENCE);
    function finish(result: "ok" | "failed" | "timeout") {
      clearTimeout(timer);
      el.onloadeddata = el.onerror = null;
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      resolve(result);
    }
    el.preload = "auto";
    el.muted = true;
    // 映像だけを開けないときは、エラーにならず音声だけが再生される。
    el.onloadeddata = () => finish(video && !el.videoWidth ? "failed" : "ok");
    el.onerror = () => finish("failed");
    el.src = url;
  });
}

/** 書き出しと同じ方法で、最初の音をデコードできるか。 */
async function audioState(track: InputAudioTrack | null) {
  if (!track || !(await new EncodedPacketSink(track).getFirstPacket()))
    return "none";
  if (!(await track.canDecode())) return "unusable";
  const buffers = new AudioBufferSink(track).buffers();
  try {
    return (await buffers.next()).done ? "unusable" : "ok";
  } catch {
    return "unusable";
  } finally {
    await buffers.return(undefined).catch(() => {});
  }
}

async function firstFrame(video: InputVideoTrack) {
  if (await video.canDecode())
    try {
      const frame = await new CanvasSink(video, { width: 160 }).getCanvas(
        await video.getFirstTimestamp(),
      );
      return frame?.canvas;
    } catch {
      // デコーダーが対応を申告していても、実際には開けないことがある。
    }
  throw Error(
    translate(
      `Chrome で扱えない映像の形式（${codecName(video)}）です。`,
      `Chrome cannot decode this video format (${codecName(video)}). `,
    ) + convertVideo(),
  );
}

async function frameRate(video: InputVideoTrack) {
  const times: number[] = [];
  try {
    for await (const { timestamp } of new EncodedPacketSink(video).packets(
      undefined,
      undefined,
      { metadataOnly: true },
    )) {
      if (timestamp > (times[0] ?? timestamp) + SAMPLE) break;
      times.push(timestamp);
    }
  } catch {
    // fps は初期値を選ぶためだけに使う。分からなくても読み込みは続ける。
    return undefined;
  }
  return peakRate(times);
}

async function openTracks(input: Input) {
  try {
    return {
      video: await input.getPrimaryVideoTrack(),
      audio: await input.getPrimaryAudioTrack(),
      duration: await input.computeDuration(),
    };
  } catch (cause) {
    throw Error(
      translate(
        "対応していない形式か、壊れているファイルです。元のアプリで開けるか確かめ、動画は MP4（H.264・AAC）、音声は WAV か MP3 に変換してから読み込んでください。",
        "This file is damaged or in an unsupported format. Check that it opens in the original app, then convert video to MP4 (H.264 / AAC) or audio to WAV or MP3 and import it again.",
      ),
      { cause },
    );
  }
}

/** 素材をプレビューと書き出しの両方で使えるか調べる。使えなければ、対処を書いたエラーを投げる。 */
export async function inspectMedia(f: File) {
  const input = new Input({ source: new BlobSource(f), formats: ALL_FORMATS });
  try {
    const { video, audio, duration } = await openTracks(input),
      sound = await audioState(audio);
    if ((!video && sound === "none") || !(duration > 0 && duration < Infinity))
      throw Error(
        translate(
          "映像も音声も入っていないファイルです。元のアプリで再生できるか確かめてください。",
          "This file has no video or audio. Check that it plays in the original app.",
        ),
      );
    if (!video && sound === "unusable")
      throw Error(
        translate(
          "Chrome で扱えない音声の形式です。",
          "Chrome cannot decode this audio format. ",
        ) + convertAudio(),
      );
    const frame = video ? await firstFrame(video) : undefined,
      preview = await playable(f, !!video);
    if (preview !== "ok")
      throw Error(
        (preview === "timeout"
          ? translate(
              "再生の準備が時間内に終わりませんでした。ほかの処理を減らして、もう一度読み込んでください。続く場合は、",
              "Preparing playback took too long. Close other heavy tasks and import it again. If this keeps happening: ",
            )
          : translate(
              "Chrome で再生できないため、プレビューに使えません。",
              "Chrome cannot play this file, so it cannot be previewed. ",
            )) + (video ? convertVideo() : convertAudio()),
      );
    return {
      duration,
      frame,
      width: video?.displayWidth ?? 0,
      height: video?.displayHeight ?? 0,
      fps: video ? await frameRate(video) : undefined,
      audioOnly: !video,
      silent: sound !== "ok",
      lostAudio: sound === "unusable" || undefined,
    };
  } finally {
    input.dispose();
  }
}
