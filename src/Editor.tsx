import { RangeField, Slider, SelectField } from "./Inputs";
import { translate } from "./preferences";
import { useEffect, useRef, useState } from "react";
import {
  active,
  rename,
  changeLines,
  add,
  change,
  clamp,
  config,
  db,
  fitTake,
  notice,
  persist,
  project,
  removeTake,
  render,
  take,
  timeline,
  total,
  ui,
  type Clip,
} from "./model";
import { Confirm, field, Panel } from "./Controls";
import { duplicate, play, ripple, seek, split } from "./keys";
import {
  addFailure,
  clearFailures,
  ImportFailures,
  LostAudio,
} from "./ImportIssues";
import { FadeFields } from "./FadeFields";
import { ExportRangeFields, ExportRangeMarks } from "./ExportRangeFields";
import { ZoomFields } from "./ZoomFields";
import { group } from "./selection";
import { NarrationButton } from "./NarrationButton";
import { FrameSize } from "./FrameSize";
import { exportMovie, importMedia } from "./media";
import { TransformFields } from "./TransformFields";
import { Visual } from "./Visual";
import { TimelineRows } from "./TimelineRows";
import { timelineDrag } from "./timelineDrag";
import { Ruler } from "./Ruler";
import { TAIL } from "./timelineScale";
import { TimelineZoom } from "./TimelineZoom";
export function Library() {
  return (
    <aside className="library">
      <label className="btn">
        {translate("＋ 動画・音声を読み込む", "＋ Import video / audio")}
        <input
          type="file"
          multiple
          hidden
          accept="video/mp4,video/quicktime,video/webm,.mov,.mkv,audio/*"
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            clearFailures();
            for (const f of files) {
              try {
                ui.busy = translate("読み込み中 ", "Importing ") + f.name;
                render();
                db.takes.unshift(await importMedia(f));
                await persist();
              } catch (error) {
                addFailure(f.name, error);
              } finally {
                ui.busy = "";
                render();
              }
            }
          }}
        />
      </label>
      <ImportFailures />
      {!db.takes.length && (
        <p>
          {config.game
            ? translate(
                "録画したテイクがここに表示されます。",
                "Recorded takes will appear here.",
              )
            : translate(
                "読み込んだ動画と音声がここに表示されます。",
                "Imported video and audio will appear here.",
              )}
        </p>
      )}
      {db.takes.map((t) => (
        <article key={t.id}>
          {t.thumb ? <img src={t.thumb} /> : <strong>♫</strong>}
          <input
            aria-label={translate("テイク名", "Take name")}
            value={t.name}
            onChange={(e) => {
              rename(t, e.target.value);
            }}
          />
          <small>
            {t.duration.toFixed(2)} {translate("秒", "s")}　
            {t.audioOnly
              ? translate("音声", "Audio")
              : t.width + "×" + t.height}
          </small>
          <LostAudio t={t} />
          <small>
            {db.lines
              .map((l) => {
                const n = l.project.clips.filter((c) => c.take === t.id).length;
                return n ? l.name + " ×" + n : "";
              })
              .filter(Boolean)
              .join(" / ") || translate("未使用", "Unused")}
          </small>
          <div>
            <button
              onClick={() =>
                change(() => {
                  add(t, ui.time);
                  ui.clip = project().clips[0].id;
                })
              }
            >
              {translate("＋ タイムラインに追加", "＋ Add to timeline")}
            </button>
            <Confirm onClick={() => void removeTake(t.id)} />
          </div>
        </article>
      ))}
    </aside>
  );
}
function Lines() {
  function select(n: number) {
    ui.playing = false;
    ui.clip = "";
    ui.time = 0;
    db.index = n;
    void persist();
  }
  function create(copy: boolean) {
    const l = timeline(translate("動画 ", "Video ") + (db.lines.length + 1)),
      p = project();
    if (copy) {
      l.name = active().name + translate(" のコピー", " copy");
      l.project = structuredClone(p);
    } else
      Object.assign(l.project, {
        scale: p.scale,
        fps: p.fps,
        gameVolume: p.gameVolume,
      });
    changeLines([...db.lines, l], db.lines.length);
  }
  return (
    <Panel title={translate("タイムライン", "Timeline")}>
      <SelectField
        inlineLabel={false}
        label={translate("タイムライン", "Timeline")}
        value={db.index}
        onChange={select}
        options={db.lines.map((line, value) => ({ value, label: line.name }))}
      />
      <input
        aria-label={translate("動画名", "Video name")}
        value={active().name}
        onChange={(e) => {
          rename(active(), e.target.value);
        }}
      />
      <div>
        <button onClick={() => create(false)}>
          {translate("新規", "New")}
        </button>
        <button onClick={() => create(true)}>
          {translate("複製", "Duplicate")}
        </button>
        {db.lines.length > 1 && (
          <Confirm
            onClick={() => {
              changeLines(
                db.lines.filter((line) => line !== active()),
                0,
              );
            }}
          />
        )}
      </div>
    </Panel>
  );
}
function Sound() {
  const p = project(),
    b = p.bgm,
    f = field(b);
  return (
    <Panel title={translate("音声", "Audio")}>
      {field(p).range("gameVolume", translate("ゲーム音", "Game audio"))}
      {b.asset && (
        <>
          <button onClick={() => change(() => (b.asset = ""))}>
            {translate("外す", "Remove")}
          </button>
          <small>{b.name}</small>
          {f.range("volume", "BGM")}
          <RangeField
            label={translate("開始位置（秒）", "Start offset (s)")}
            min={0}
            step={0.1}
            value={b.offset}
            onChange={(n) => change(() => (b.offset = n), "offset")}
          />
          {f.check("loop", translate("くり返し", "Loop"))}
          {f.range(
            "fadeIn",
            translate("フェードイン", "Fade in"),
            0,
            3,
            0.1,
            false,
          )}
          {f.range(
            "fadeOut",
            translate("フェードアウト", "Fade out"),
            0,
            5,
            0.1,
            false,
          )}
        </>
      )}
    </Panel>
  );
}
function Export() {
  const p = project(),
    f = field(p);
  const [link, setLink] = useState<Awaited<ReturnType<typeof exportMovie>>>();
  useEffect(
    () => () => {
      link?.release();
    },
    [link],
  );
  async function run() {
    seek(ui.time);
    try {
      ui.busy = translate("書き出し中 0%", "Exporting 0%");
      render();
      const result = await exportMovie(p, active().name, (n) => {
        const msg = translate("書き出し中 ", "Exporting ") + n + "%";
        if (ui.busy !== msg) {
          ui.busy = msg;
          render();
        }
      });
      setLink(result);
      Object.assign(document.createElement("a"), {
        href: result.href,
        download: result.download,
      }).click();
      notice(
        result.hevc
          ? translate(
              "書き出しました。H.264 で扱えない大きさのため、形式は HEVC です",
              "Export complete. Saved as HEVC because the size is too large for H.264",
            )
          : translate("書き出しました", "Export complete"),
      );
    } catch (e) {
      notice(e);
    } finally {
      ui.busy = "";
      render();
    }
  }
  return (
    <Panel title={translate("書き出し", "Export")}>
      <FrameSize />
      {f.select(
        "scale",
        translate("書き出すサイズ", "Export size"),
        [0.5, 1],
        [
          translate("画面サイズの半分", "Half"),
          translate("画面サイズと同じ", "Full"),
        ],
      )}
      {f.select("fps", "fps", [60, 30])}
      <ExportRangeFields />
      <button className="primary" disabled={!p.clips.length} onClick={run}>
        {translate("MP4 を書き出す", "Export MP4")}
      </button>
      {link && (
        <a href={link.href} download={link.download}>
          {link.download}
        </a>
      )}
    </Panel>
  );
}
function Speed({ c }: { c: Clip }) {
  const update = (n: number) =>
    change(() => (c.speed = clamp(Math.round(n * 100) / 100, 0.1, 8)), "speed");
  return (
    <Panel title={translate("クリップ", "Clip")}>
      <RangeField
        label={translate("配置位置（秒）", "Layer start (s)")}
        min={0}
        step={0.01}
        value={c.at}
        onChange={(value) =>
          change(() => (c.at = Math.max(0, value)), c.id + "-at")
        }
      />
      {field(c).range("volume", translate("音量", "Volume"))}
      {!take(c.take).audioOnly &&
        field(c).range("opacity", translate("不透明度", "Opacity"))}
      <FadeFields c={c} />
      <RangeField
        key={c.id}
        label={translate("再生速度", "Speed")}
        min={0.1}
        max={8}
        step={0.01}
        value={c.speed}
        onChange={update}
      />
      <div>
        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
          <button
            key={n}
            className={c.speed === n ? "on" : ""}
            onClick={() => update(n)}
          >
            ×{n}
          </button>
        ))}
      </div>
    </Panel>
  );
}
export function Editor() {
  const c = project().clips.find((c) => c.id === ui.clip);
  return (
    <aside>
      <Lines />
      {c && !c.locked && <Speed key={c.id} c={c} />}
      {c && !c.locked && !take(c.take).audioOnly && (
        <Panel title={translate("変形", "Transform")}>
          <TransformFields
            key={c.id}
            value={c.transform}
            full={fitTake(take(c.take))}
          />
        </Panel>
      )}
      {c && !c.locked && !take(c.take).audioOnly && (
        <ZoomFields key={"zoom-" + c.id} c={c} />
      )}
      <Export />
      <Sound />
      <Visual />
    </aside>
  );
}
const gutter = 184;
export function Tracks() {
  const { bgm } = project(),
    d = total(),
    z = ui.zoom,
    scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroll.current!,
      x = ui.time * z;
    if (x < el.scrollLeft + 40) el.scrollLeft = x - 40;
    if (x > el.scrollLeft + el.clientWidth - gutter - 40)
      el.scrollLeft = x - el.clientWidth + gutter + 40;
  }, [ui.time, z]);
  return (
    <footer>
      <div>
        <button className="play-toggle" onClick={play}>
          <span style={{ visibility: ui.playing ? "hidden" : "visible" }}>
            {translate("▶ 再生", "▶ Play")}
          </span>
          <span style={{ visibility: ui.playing ? "visible" : "hidden" }}>
            {translate("Ⅱ 停止", "Ⅱ Pause")}
          </span>
        </button>
        <output>
          {ui.time.toFixed(2)} / {d.toFixed(2)} s
        </output>
        <Slider
          min={0}
          max={d}
          step=".001"
          value={ui.time}
          onChange={(e) => seek(+e.target.value)}
        />
      </div>
      <div>
        <button onClick={split}>{translate("分割 S", "Split S")}</button>
        <button onClick={() => duplicate()}>
          {translate("複製", "Duplicate")}
        </button>
        <button onClick={() => duplicate(true)}>
          {translate("削除", "Delete")}
        </button>
        <button
          title={translate(
            "選んだクリップの区間を、ロックしていない全レイヤーから除いて後ろを詰める（Shift+Delete）",
            "Remove the selected clip's time range from all unlocked layers and close the gap (Shift+Delete)",
          )}
          onClick={ripple}
        >
          {translate("削除して詰める", "Ripple delete")}
        </button>
        <NarrationButton />
        {!!group().length && (
          <span className="chosen-count">
            {translate(
              `${group().length} 件を選択中`,
              `${group().length} selected`,
            )}
          </span>
        )}
        <span className="grow" />
        <TimelineZoom scroll={scroll} gutter={gutter} duration={d} />
      </div>
      <div ref={scroll} className="scroll">
        <div
          className="track"
          style={{ width: gutter + d * z + TAIL }}
          onPointerDown={(e) => timelineDrag(e, gutter)}
        >
          <Ruler
            label={translate("レイヤー", "Layers")}
            duration={d}
            zoom={z}
            gutter={gutter}
          />
          <TimelineRows gutter={gutter} />
          <ExportRangeMarks gutter={gutter} zoom={z} />
          {bgm.asset && (
            <div className="sound" style={{ marginLeft: gutter, width: d * z }}>
              ♫ {bgm.name}
            </div>
          )}
          <b style={{ left: gutter + ui.time * z }} />
        </div>
      </div>
    </footer>
  );
}
