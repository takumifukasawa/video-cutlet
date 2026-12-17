import { Slider, SelectField } from "./Inputs";
import { translate } from "./preferences";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  active,
  rename,
  changeLines,
  add,
  change,
  clamp,
  db,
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
import { Confirm, field, Panel, Upload } from "./Controls";
import { duplicate, play, seek, split } from "./keys";
import { exportMovie } from "./media";
import { Visual } from "./Visual";
export function Library() {
  return (
    <aside className="library">
      {!db.takes.length && (
        <p>
          {translate(
            "録画したテイクがここに表示されます。",
            "Recorded takes will appear here.",
          )}
        </p>
      )}
      {db.takes.map((t) => (
        <article key={t.id}>
          <img src={t.thumb} />
          <input
            aria-label={translate("テイク名", "Take name")}
            value={t.name}
            onChange={(e) => {
              rename(t, e.target.value);
            }}
          />
          <small>
            {t.duration.toFixed(2)} {translate("秒", "s")}　{t.width}×{t.height}
          </small>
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
                  add(t);
                  ui.clip = project().clips.at(-1)!.id;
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
      <div>
        <Upload
          label={
            b.asset
              ? translate("BGM を変更", "Change music")
              : translate("＋ BGM", "＋ Add music")
          }
          accept="audio/*"
          done={(asset, name) =>
            change(() => Object.assign(b, { asset, name }))
          }
        />
        {b.asset && (
          <button onClick={() => change(() => (b.asset = ""))}>
            {translate("外す", "Remove")}
          </button>
        )}
      </div>
      {b.asset && (
        <>
          <small>{b.name}</small>
          {f.range("volume", "BGM")}
          <label>
            {translate("開始位置（秒）", "Start offset (s)")}
            <input
              type="number"
              min={0}
              step={0.1}
              value={b.offset}
              onChange={(e) =>
                change(
                  () => (b.offset = Math.max(0, +e.target.value)),
                  "offset",
                )
              }
            />
          </label>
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
  const [link, setLink] = useState<{ href: string; download: string }>();
  useEffect(
    () => () => {
      if (link) URL.revokeObjectURL(link.href);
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
      Object.assign(document.createElement("a"), result).click();
      notice(translate("書き出しました", "Export complete"));
    } catch (e) {
      notice(e);
    } finally {
      ui.busy = "";
      render();
    }
  }
  return (
    <Panel title={translate("書き出し", "Export")}>
      {f.select(
        "scale",
        translate("サイズ", "Size"),
        [0.5, 1],
        [
          translate("録画サイズの半分", "Half resolution"),
          translate("録画サイズ", "Full resolution"),
        ],
      )}
      {f.select("fps", "fps", [60, 30])}
      <button className="primary" disabled={!p.clips.length} onClick={run}>
        {translate("MP4 を書き出す", "Export MP4")}
      </button>
      {link && <a {...link}>{link.download}</a>}
    </Panel>
  );
}
function Speed({ c }: { c: Clip }) {
  const update = (n: number) =>
    change(() => (c.speed = clamp(Math.round(n * 100) / 100, 0.1, 8)), "speed");
  return (
    <Panel title={translate("クリップ", "Clip")}>
      <label>
        {translate("再生速度", "Speed")}
        <input
          key={c.speed}
          type="number"
          defaultValue={c.speed}
          min=".1"
          max="8"
          step=".01"
          onBlur={(e) => {
            if (+e.target.value !== c.speed) update(+e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </label>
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
      {c && <Speed key={c.id} c={c} />}
      <Export />
      <Sound />
      <Visual />
    </aside>
  );
}
export function Tracks() {
  const { clips, bgm } = project(),
    d = total(),
    z = ui.zoom,
    scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroll.current!,
      x = ui.time * z;
    if (x < el.scrollLeft + 40) el.scrollLeft = x - 40;
    if (x > el.scrollLeft + el.clientWidth - 40)
      el.scrollLeft = x - el.clientWidth + 40;
  }, [ui.time, z]);
  function drag(e: PointerEvent<HTMLDivElement>) {
    const el = e.currentTarget,
      target = e.target as HTMLElement;
    const c = clips.find(
        (c) => c.id === target.closest("[data-id]")?.getAttribute("data-id"),
      ),
      edge = target.dataset.edge;
    const origin = e.clientX,
      old = c && { ...c },
      key = uid();
    const time = (x: number) => (x - el.getBoundingClientRect().left) / z;
    let moved = false;
    ui.playing = false;
    if (c) {
      ui.clip = c.id;
      render();
    } else seek(time(origin));
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (m) => {
      if (!el.hasPointerCapture(m.pointerId)) return;
      if (!c || !old) return seek(time(m.clientX));
      const dx = m.clientX - origin;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      change(() => {
        if (edge === "left")
          c.start = clamp(
            old.start + (dx / z) * c.speed,
            0,
            Math.max(0, c.end - 0.1),
          );
        else if (edge === "right")
          c.end = clamp(
            old.end + (dx / z) * c.speed,
            c.start + 0.1,
            take(c.take).duration,
          );
        else {
          const pos = time(m.clientX);
          const index = clips.findIndex(
            (_, i) => total(clips.slice(0, i + 1)) > pos,
          );
          clips.splice(clips.indexOf(c), 1);
          clips.splice(index < 0 ? clips.length : index, 0, c);
        }
      }, key);
    };
    el.onpointerup = (m) => {
      if (!moved) seek(time(m.clientX));
      el.onpointermove = null;
    };
  }
  const step = z < 30 ? 5 : 1;
  return (
    <footer>
      <div>
        <button onClick={play}>
          {ui.playing
            ? translate("Ⅱ 停止", "Ⅱ Pause")
            : translate("▶ 再生", "▶ Play")}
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
        <span className="grow" />
        <label>
          {translate("倍率", "Zoom")}
          <Slider
            min={10}
            max={300}
            value={z}
            onChange={(e) => {
              ui.zoom = +e.target.value;
              render();
            }}
          />
        </label>
      </div>
      <div ref={scroll} className="scroll">
        <div
          className="track"
          style={{ width: d * z + 80 }}
          onPointerDown={drag}
        >
          <div className="ruler">
            {Array.from({ length: Math.floor(d / step) + 1 }, (_, i) => (
              <small key={i} style={{ left: i * step * z }}>
                {i * step}s
              </small>
            ))}
          </div>
          <div className="clips">
            {clips.map((c) => (
              <div
                data-id={c.id}
                className={"clip " + (c.id === ui.clip ? "chosen" : "")}
                key={c.id}
                style={{ width: length(c) * z }}
              >
                <i data-edge="left" />
                <img src={take(c.take).thumb} />
                <span>
                  {take(c.take).name}
                  <br />×{c.speed}　{length(c).toFixed(2)}s
                </span>
                <i data-edge="right" />
              </div>
            ))}
          </div>
          <div className="sound" style={{ width: bgm.asset ? d * z : "100%" }}>
            {bgm.asset ? "♫ " + bgm.name : "BGM"}
          </div>
          <b style={{ left: ui.time * z }} />
        </div>
      </div>
    </footer>
  );
}
