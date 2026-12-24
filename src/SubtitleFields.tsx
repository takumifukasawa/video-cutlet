import { RangeField } from "./Inputs";
import {
  change,
  item,
  notice,
  project,
  render,
  total,
  ui,
  uid,
  type Item,
} from "./model";
import { translate } from "./preferences";
import { decodeText, parseSrt, type Cue } from "./subtitles";
import "./subtitles.css";

const SHORTEST = 0.05;

/** 字幕を選び、見える位置へ移る。 */
export function selectCue(i: Item, c: Cue) {
  ui.selected = i.id;
  ui.cue = c.id;
  ui.group = [];
  ui.clip = "";
  ui.playing = false;
  if (ui.time < c.from || ui.time >= c.to) ui.time = Math.min(c.from, total());
  render();
}
async function load(file: File) {
  const { cues, skipped } = parseSrt(
    decodeText(new Uint8Array(await file.arrayBuffer())),
    uid,
  );
  if (!cues.length)
    throw Error(
      translate(
        "字幕が見つかりません。SRT ファイルを選んでください",
        "No subtitles found. Choose an SRT file",
      ),
    );
  change(() => {
    const i: Item = {
      ...item("", file.name),
      text: "",
      y: 0.88,
      size: 70,
      strokeWidth: 10,
      cues,
    };
    project().visual.items.push(i);
    ui.selected = i.id;
    ui.cue = "";
    ui.clip = "";
  });
  const d = total(),
    late = d ? cues.filter((c) => c.from >= d).length : 0;
  notice(
    [
      translate(
        `字幕を ${cues.length} 件読み込みました`,
        `Loaded ${cues.length} subtitles`,
      ),
      skipped &&
        translate(
          `時刻が正しくないか本文が空の ${skipped} 件は読み込んでいません`,
          `Skipped ${skipped} with invalid times or no text`,
        ),
      late &&
        translate(
          `${late} 件は動画の終わりより後ろにあり、表示されません`,
          `${late} start after the video ends and will not show`,
        ),
    ]
      .filter(Boolean)
      .join(translate("。", ". ")),
  );
}
export function SubtitleUpload() {
  return (
    <label className="btn">
      {translate("＋ 字幕（SRT）", "＋ Subtitles (SRT)")}
      <input
        hidden
        type="file"
        accept=".srt"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) load(f).catch(notice);
        }}
      />
    </label>
  );
}
const clock = (t: number) =>
  Math.floor(t / 60) + ":" + (t % 60).toFixed(1).padStart(4, "0");

/** 字幕の本文と時刻。書体や位置は全件で共有する。 */
export function SubtitleFields({ i, cues }: { i: Item; cues: Cue[] }) {
  const now = cues.find((c) => c.id === ui.cue);
  return (
    <>
      <ul className="cues">
        {cues.map((c) => (
          <li key={c.id} className={c === now ? "selected" : ""}>
            <button onClick={() => selectCue(i, c)}>{clock(c.from)}</button>
            <textarea
              aria-label={translate("字幕の本文", "Subtitle text")}
              rows={1}
              value={c.text}
              onFocus={() => c !== now && selectCue(i, c)}
              onChange={(e) => change(() => (c.text = e.target.value), c.id)}
            />
          </li>
        ))}
      </ul>
      <div>
        <button
          onClick={() =>
            change(() => {
              const c = {
                id: uid(),
                from: ui.time,
                to: ui.time + 2,
                text: translate("字幕", "Subtitle"),
              };
              cues.push(c);
              cues.sort((a, b) => a.from - b.from);
              ui.cue = c.id;
            })
          }
        >
          {translate("再生位置に追加", "Add at playhead")}
        </button>
        <button
          disabled={!now}
          onClick={() => change(() => cues.splice(cues.indexOf(now!), 1))}
        >
          {translate("この字幕を削除", "Delete subtitle")}
        </button>
      </div>
      {now && (
        <>
          <RangeField
            label={translate("字幕の開始（秒）", "Subtitle from (s)")}
            min={0}
            step={0.01}
            value={now.from}
            onChange={(t) =>
              change(
                () => (now.from = Math.max(0, Math.min(t, now.to - SHORTEST))),
                now.id + "from",
              )
            }
          />
          <RangeField
            label={translate("字幕の終了（秒）", "Subtitle until (s)")}
            min={0}
            step={0.01}
            value={now.to}
            onChange={(t) =>
              change(
                () => (now.to = Math.max(t, now.from + SHORTEST)),
                now.id + "to",
              )
            }
          />
        </>
      )}
    </>
  );
}
