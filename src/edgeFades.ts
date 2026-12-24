import type { Clip } from "./model";

/** 音の途中で切ったときの雑音を防ぐフェードの長さ（秒）。音量の変化としては聞こえない短さにする。 */
const FADE = 0.005;
const NEAR = 0.001;
const finish = (c: Clip) => c.at + (c.end - c.start) / c.speed;

/** a の終わりから b へ、同じ素材の音が途切れずに続くか。 */
const continues = (a: Clip, b: Clip) =>
  a.take === b.take &&
  a.speed === b.speed &&
  a.volume === b.volume &&
  !a.muted &&
  !b.muted &&
  Math.abs(a.end - b.start) < NEAR &&
  Math.abs(finish(a) - b.at) < NEAR;

/** クリップの両端に付けるフェードの長さ（秒）。分割しただけの切れ目と、素材の先頭には付けない。 */
export function edgeFades(c: Clip, clips: Clip[]) {
  const fade = Math.min(FADE, (finish(c) - c.at) / 2);
  return {
    in: c.start < NEAR || clips.some((o) => continues(o, c)) ? 0 : fade,
    out: clips.some((o) => continues(c, o)) ? 0 : fade,
  };
}
/** c が鳴る間の音量を設定する。 */
export function scheduleVolume(volume: AudioParam, c: Clip, clips: Clip[]) {
  const fade = edgeFades(c, clips),
    end = finish(c);
  volume.setValueAtTime(fade.in ? 0 : c.volume, c.at);
  if (fade.in) volume.linearRampToValueAtTime(c.volume, c.at + fade.in);
  if (fade.out) {
    volume.setValueAtTime(c.volume, end - fade.out);
    volume.linearRampToValueAtTime(0, end);
  }
}
