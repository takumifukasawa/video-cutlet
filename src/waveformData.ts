import { db, movie, subscribe, ui, type Take } from "./model";
import { file, save } from "./storage";
import { openTakeAudio } from "./takeAudio";
import { addPeaks, RATE } from "./wavePeaks";

/** 一度にデコードする長さ（秒）。長い素材でも、この分だけをメモリに載せる。 */
const WINDOW = 10;
/** 保存した波形の形式。先頭の 1 バイトに置き、違えば計算し直す。 */
const FORMAT = 1;

export type Wave = { peaks: Uint8Array<ArrayBuffer>; version: number };
const waves = new Map<string, Wave>(),
  listeners = new Set<() => void>();
export function onWave(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function changed(wave: Wave) {
  wave.version++;
  listeners.forEach((fn) => fn());
}
const path = (t: Take) => "takes/" + t.id + ".peaks";
const exists = (t: Take) => db.takes.some((other) => other.id === t.id);

/** 再生・録画・読み込み・書き出しの間は待つ。 */
function idle() {
  const ready = () => db.edit && !ui.playing && !ui.busy;
  return new Promise<void>((done) => {
    if (ready()) return done();
    const stop = subscribe(() => {
      if (!ready()) return;
      stop();
      done();
    });
  });
}
async function restore(t: Take, wave: Wave) {
  const response = await fetch(file(path(t)));
  if (response.status !== 200) return false;
  const data = new Uint8Array(await response.arrayBuffer());
  if (data[0] !== FORMAT || data.length !== wave.peaks.length + 1) return false;
  wave.peaks.set(data.subarray(1));
  changed(wave);
  return true;
}
async function measure(t: Take, wave: Wave) {
  await idle();
  if (!exists(t)) return;
  const sound = await openTakeAudio(file(movie(t.id)));
  if (!sound) return;
  try {
    for (let from = 0; from < t.duration; from += WINDOW) {
      await idle();
      if (!exists(t)) return;
      const buffer = await sound.read(
        from,
        Math.min(t.duration, from + WINDOW),
      );
      if (!buffer) continue;
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
        buffer.getChannelData(i),
      );
      addPeaks(wave.peaks, channels, buffer.sampleRate, from);
      changed(wave);
    }
  } finally {
    sound.close();
  }
  if (!exists(t)) return;
  const data = new Uint8Array(wave.peaks.length + 1);
  data[0] = FORMAT;
  data.set(wave.peaks, 1);
  await save(path(t), new Blob([data]));
}
let queue = Promise.resolve();
/** 波形。無ければ、保存したものを読むか、素材から順に計算する。 */
export function waveOf(t: Take): Wave {
  let wave = waves.get(t.id);
  if (!wave) {
    const next: Wave = {
      peaks: new Uint8Array(Math.ceil(t.duration * RATE)),
      version: 0,
    };
    waves.set(t.id, (wave = next));
    // 波形が無くても編集はできるため、失敗しても画面には出さない。
    const saved = restore(t, next).catch(() => false);
    queue = queue
      .then(async () => {
        if (!(await saved)) await measure(t, next);
      })
      .catch((error) => console.warn("waveform", t.name, error));
  }
  return wave;
}
