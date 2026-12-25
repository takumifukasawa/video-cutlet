import { snapAt } from "./snap";
import { RangeField, Slider, SelectField } from "./Inputs";
import { translate } from "./preferences";
import { useEffect, useRef, useState, type PointerEvent } from "react";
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
  length,
  notice,
  persist,
  project,
  removeTake,
  render,
  take,
  timeline,
  total,
  ui,
  uid,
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
import { FadeFields, FadeMarks } from "./FadeFields";
import { ExportRangeFields, ExportRangeMarks } from "./ExportRangeFields";
import { ZoomFields, ZoomMarks } from "./ZoomFields";
import { groupMove } from "./groupMove";
import { adds, group, isChosen, selectOnly, toggleChosen } from "./selection";
import { NarrationButton } from "./NarrationButton";
import { FrameSize } from "./FrameSize";
import { exportMovie, importMedia } from "./media";
import { TransformFields } from "./TransformFields";
import { Visual } from "./Visual";
import { ItemTracks } from "./ItemTracks";
import { Ruler } from "./Ruler";
import { TAIL } from "./timelineScale";
import { TimelineZoom } from "./TimelineZoom";
import { Waveform } from "./Waveform";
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
  const { clips, bgm } = project(),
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
  function drag(e: PointerEvent<HTMLDivElement>) {
    const el = e.currentTarget,
      target = e.target as HTMLElement;
    if (target.closest(".layer-label")) return;
    const c = clips.find(
        (c) => c.id === target.closest("[data-id]")?.getAttribute("data-id"),
      ),
      edge = target.dataset.edge;
    const row = c ? clips.indexOf(c) : 0,
      height =
        target.closest(".layer-row")?.getBoundingClientRect().height ?? 1;
    const origin = e.clientX,
      old = c && { ...c },
      key = uid();
    if (c && adds(e)) return toggleChosen(c.id);
    const chosen = c && !edge ? group() : [],
      together = !!c && chosen.includes(c.id);
    const edges =
      c && !edge
        ? clips
            .filter(
              (other) =>
                other !== c && !(together && chosen.includes(other.id)),
            )
            .flatMap((other) => [other.at, other.at + length(other)])
        : [];
    const time = (x: number) =>
      (x - el.getBoundingClientRect().left - gutter) / z;
    let moved = false;
    ui.playing = false;
    if (c) {
      if (together) ui.clip = c.id;
      else selectOnly(c.id);
      render();
    } else seek(time(origin));
    el.setPointerCapture(e.pointerId);
    const move = groupMove(clips, project().visual.items, chosen);
    el.onpointermove = (m) => {
      if (!el.hasPointerCapture(m.pointerId)) return;
      if (!c || !old || c.locked) return seek(time(m.clientX));
      const dx = m.clientX - origin;
      const dy = m.clientY - e.clientY;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      moved = true;
      change(() => {
        if (edge === "left") {
          c.start = clamp(
            old.start + (dx / z) * c.speed,
            Math.max(0, old.start - old.at * c.speed),
            Math.max(old.start, c.end - 0.05),
          );
          c.at = Math.max(0, old.at + (c.start - old.start) / c.speed);
        } else if (edge === "right")
          c.end = clamp(
            old.end + (dx / z) * c.speed,
            Math.min(old.end, c.start + 0.05),
            take(c.take).duration,
          );
        else {
          const index = clamp(
            row + Math.round(dy / height),
            0,
            clips.length - 1,
          );
          const free = Math.max(0, old.at + dx / z),
            at =
              Math.abs(dx) < 3
                ? old.at
                : m.shiftKey
                  ? snapAt(free, length(old), edges, z)
                  : free;
          if (together) return move(at - old.at);
          c.at = at;
          clips.splice(clips.indexOf(c), 1);
          clips.splice(index, 0, c);
        }
      }, key);
    };
    el.onpointerup = (m) => {
      if (!moved) {
        // 動かさずに離したら、押したものだけを選ぶ。
        if (c && together) selectOnly(c.id);
        seek(time(m.clientX));
      }
      el.onpointermove = null;
    };
  }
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
          onPointerDown={drag}
        >
          <Ruler
            label={translate("レイヤー", "Layers")}
            duration={d}
            zoom={z}
            gutter={gutter}
          />
          <ItemTracks gutter={gutter} />
          {clips.map((c, index) => {
            const info = take(c.take);
            function toggle(
              key: "hidden" | "muted" | "locked",
              label: string,
              icon: string,
            ) {
              return (
                <button
                  aria-label={label}
                  title={label}
                  aria-pressed={!!c[key]}
                  disabled={key !== "locked" && c.locked}
                  onClick={() => change(() => (c[key] = !c[key]))}
                >
                  {icon}
                </button>
              );
            }
            return (
              <div
                key={c.id}
                className={"layer-row" + (isChosen(c.id) ? " selected" : "")}
              >
                <div className="layer-label">
                  {info.audioOnly ? (
                    <span>♫</span>
                  ) : (
                    toggle(
                      "hidden",
                      translate("映像を非表示", "Hide video"),
                      c.hidden ? "○" : "◉",
                    )
                  )}
                  {toggle("muted", translate("ミュート", "Mute"), "M")}
                  {toggle("locked", translate("ロック", "Lock"), "L")}
                  <button
                    className="layer-name"
                    title={info.name}
                    onClick={(e) =>
                      adds(e) ? toggleChosen(c.id) : selectOnly(c.id)
                    }
                  >
                    {index + 1}　{info.name}
                  </button>
                </div>
                <div
                  data-id={c.id}
                  className={
                    "clip " +
                    (info.audioOnly ? "audio " : "") +
                    (isChosen(c.id) ? "chosen " : "") +
                    (c.locked ? "locked" : "")
                  }
                  style={{ left: gutter + c.at * z, width: length(c) * z }}
                >
                  <i data-edge="left" />
                  {info.thumb && <img draggable={false} src={info.thumb} />}
                  {!info.silent && (
                    <Waveform
                      take={info}
                      at={c.at}
                      start={c.start}
                      end={c.end}
                      speed={c.speed}
                      zoom={z}
                      gutter={gutter}
                    />
                  )}
                  <FadeMarks c={c} zoom={z} />
                  <ZoomMarks c={c} zoom={z} />
                  <span>
                    {info.audioOnly ? "♫ " : ""}
                    {info.name}　×{c.speed}　{length(c).toFixed(2)}s
                  </span>
                  <i data-edge="right" />
                </div>
              </div>
            );
          })}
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
