import { useEffect, useRef, useState } from "react";
import { importMedia } from "./media";
import {
  active,
  add,
  change,
  db,
  notice,
  persist,
  project,
  render,
  total,
  ui,
} from "./model";
import { recordNarration, type Narration } from "./narration";
import { translate } from "./preferences";
import { selectOnly } from "./selection";

/** 動画の再生は録音より遅れて始まる。この秒数だけ進んだところで、遅れを測る。 */
const SETTLE = 0.3;

/** 再生しながらマイクの音を録り、再生位置に音声の行として置く。 */
export function NarrationButton() {
  const [on, setOn] = useState(false),
    /** マイクの許可を待っている間。二重に録り始めない。 */
    [asking, setAsking] = useState(false),
    running = useRef<Narration>(undefined),
    /** 録り始めた再生位置とタイムライン、録音に対する再生の遅れ（秒）。 */
    session = useRef({ at: 0, line: "", late: 0, measured: false });
  useEffect(() => {
    if (!on) return;
    let raf = requestAnimationFrame(function watch() {
      const s = session.current;
      if (!s.measured && ui.playing && ui.time - s.at > SETTLE) {
        s.late = Math.max(0, running.current!.elapsed() - (ui.time - s.at));
        s.measured = true;
      }
      raf = requestAnimationFrame(watch);
    });
    const leave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", leave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("beforeunload", leave);
    };
  }, [on]);
  useEffect(() => () => running.current?.cancel(), []);

  async function start() {
    setAsking(true);
    try {
      ui.playing = false;
      if (ui.time >= total()) ui.time = 0;
      render();
      const narration = await recordNarration();
      running.current = narration;
      session.current = {
        at: ui.time,
        line: active().id,
        late: 0,
        measured: false,
      };
      setOn(true);
      ui.playing = total() > 0;
      render();
    } catch (error) {
      notice(error);
    } finally {
      setAsking(false);
    }
  }
  async function stop() {
    const narration = running.current!,
      { at, line, late } = session.current;
    running.current = undefined;
    setOn(false);
    ui.playing = false;
    try {
      ui.busy = translate("録音を保存中", "Saving narration");
      render();
      const blob = await narration.stop(),
        n = db.takes.filter((t) => t.name.startsWith(label())).length + 1,
        t = await importMedia(
          new File([blob], `${label()} ${n}`, { type: blob.type }),
        );
      db.takes.unshift(t);
      await persist();
      ui.busy = "";
      // 録っている間に別のタイムラインへ移ったら、素材としてだけ残す。
      if (active().id === line)
        change(() => {
          add(t, at);
          const [c] = project().clips;
          c.start = Math.min(late, t.duration / 2);
          selectOnly(c.id);
        });
    } catch (error) {
      notice(error);
    } finally {
      ui.busy = "";
      render();
    }
  }
  return (
    <button
      className={on ? "on" : ""}
      aria-pressed={on}
      disabled={asking}
      title={translate(
        "再生しながらマイクの音を録る。スピーカーの音が入らないように、イヤホンを使う",
        "Record the microphone while the timeline plays. Use headphones to keep the speakers out",
      )}
      onClick={() => void (on ? stop() : start())}
    >
      {on
        ? translate("■ 録音を終える", "■ Stop recording")
        : translate("● ナレーション", "● Narration")}
    </button>
  );
}
const label = () => translate("ナレーション", "Narration");
