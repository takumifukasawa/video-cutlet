import { translate } from "./preferences";

/** マイクの録音。elapsed は、録り始めてからの秒数。 */
export type Narration = {
  elapsed: () => number;
  stop: () => Promise<Blob>;
  cancel: () => void;
};
const types = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus"];

function explain(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError")
    return Error(
      translate(
        "マイクを使えません。ブラウザのアドレス欄の左のアイコンと、macOS のシステム設定 → プライバシーとセキュリティ → マイクで許可してください",
        "Microphone access is blocked. Allow it in the browser's site settings and in the system privacy settings",
      ),
    );
  if (name === "NotFoundError")
    return Error(translate("マイクが見つかりません", "No microphone found"));
  return error;
}
export async function recordNarration(): Promise<Narration> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    throw explain(error);
  }
  const release = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const recorder = new MediaRecorder(stream, {
        mimeType: types.find((t) => MediaRecorder.isTypeSupported(t)),
        audioBitsPerSecond: 192000,
      }),
      chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise<Blob>((done, failed) => {
      recorder.onstop = () => {
        release();
        done(new Blob(chunks, { type: recorder.mimeType }));
      };
      recorder.onerror = () => {
        release();
        failed(Error(translate("録音に失敗しました", "Recording failed")));
      };
    });
    // 待つ前に失敗しても、未処理のエラーにしない。
    stopped.catch(() => {});
    await new Promise<void>((started) => {
      recorder.onstart = () => started();
      recorder.start();
    });
    const from = performance.now();
    return {
      elapsed: () => (performance.now() - from) / 1000,
      stop() {
        // マイクが外れると、先に止まっていることがある。
        if (recorder.state !== "inactive") recorder.stop();
        return stopped;
      },
      cancel() {
        if (recorder.state !== "inactive") recorder.stop();
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
