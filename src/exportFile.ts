import {
  EncodedAudioPacketSource,
  Mp4OutputFormat,
  Output,
  StreamTarget,
} from "mediabunny";
import { translate } from "./preferences";
import { audioCodec, encodeAudio, exportCodec, videoSource } from "./encode";

const lock = (name: string) => "cutlet-export-" + name;
const folder = async () =>
  (await navigator.storage.getDirectory()).getDirectoryHandle("exports", {
    create: true,
  });
/** 使っているタブの無い書き出しファイルを消す。 */
export async function sweepExports() {
  const dir = await folder();
  for await (const name of dir.keys())
    await navigator.locks.request(
      lock(name),
      { ifAvailable: true },
      async (free) => {
        if (free) await dir.removeEntry(name).catch(() => {});
      },
    );
}
/** ブラウザ専用の保存領域にファイルを作る。release を呼ぶかタブを閉じると、消してよいものになる。 */
async function createFile() {
  await sweepExports();
  const dir = await folder(),
    name = crypto.randomUUID() + ".mp4";
  let unlock = () => {};
  await new Promise<void>((held) => {
    void navigator.locks.request(lock(name), () => {
      held();
      return new Promise<void>((done) => (unlock = done));
    });
  });
  const handle = await dir.getFileHandle(name, { create: true });
  return {
    handle,
    release() {
      unlock();
      void dir.removeEntry(name).catch(() => {});
    },
  };
}

/** 書きながら MP4 を作る。長い動画でも、出力全体をメモリに載せない。 */
export async function exportFile(
  el: HTMLCanvasElement,
  fps: number,
  frames: number,
  sound: AudioBuffer,
) {
  const format = await exportCodec(el.width, el.height, fps);
  if (!format)
    throw Error(
      translate(
        `${el.width} × ${el.height} は大きすぎるため書き出せません。画面サイズか書き出しのサイズを小さくしてください`,
        `${el.width} × ${el.height} is too large to export. Choose a smaller canvas or export size`,
      ),
    );
  const codec = await audioCodec(),
    packets = await encodeAudio(sound, codec),
    { handle, release } = await createFile();
  try {
    const out = new Output({
      // 必要な領域を先頭に確保し、読み込みながら再生できる並びにする。
      format: new Mp4OutputFormat({ fastStart: "reserve" }),
      target: new StreamTarget(await handle.createWritable(), {
        chunked: true,
      }),
    });
    const video = videoSource(el, fps, false, format),
      audio = new EncodedAudioPacketSource(codec);
    out.addVideoTrack(video, { frameRate: fps, maximumPacketCount: frames });
    out.addAudioTrack(audio, { maximumPacketCount: packets.length });
    await out.start();
    let n = 0;
    /** 映像と並べて書くため、end 秒までの音声を足す。 */
    async function addSound(end: number) {
      for (; n < packets.length && packets[n][0].timestamp < end; n++)
        await audio.add(...packets[n]);
    }
    return {
      async frame(t: number) {
        await addSound(t);
        await video.add(t, 1 / fps);
      },
      async finish() {
        await addSound(Infinity);
        await out.finalize();
        return { file: await handle.getFile(), release, format };
      },
      async cancel() {
        await out.cancel().catch(() => {});
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
