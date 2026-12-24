import { useState } from "react";
import { EASE, SHORTEST, visibleZooms, type Zoom } from "./clipZoom";
import { field, Panel } from "./Controls";
import { RangeField } from "./Inputs";
import { change, clamp, length, render, ui, uid, type Clip } from "./model";
import { translate } from "./preferences";
import "./clipZoom.css";

/** 新しい寄りの長さ（タイムラインの秒）。 */
const LENGTH = 2;

/** 映像の一部を拡大する区間。時刻はタイムラインの秒で見せ、素材の秒で持つ。 */
export function ZoomFields({ c }: { c: Clip }) {
  const [picked, pick] = useState(""),
    list = visibleZooms(c),
    now = list.find((z) => z.id === picked),
    toTimeline = (t: number) => c.at + (t - c.start) / c.speed,
    toSource = (t: number) => c.start + (t - c.at) * c.speed;
  /** 寄り終えた位置へ移り、範囲を見ながら直せるようにする。 */
  function show(z: Zoom) {
    pick(z.id);
    ui.playing = false;
    ui.time = clamp(
      Math.min(toTimeline(z.from) + EASE, toTimeline((z.from + z.to) / 2)),
      c.at,
      c.at + length(c) - 0.001,
    );
    render();
  }
  function add() {
    const at = clamp(ui.time, c.at, c.at + length(c) - SHORTEST),
      from = toSource(at),
      z: Zoom = {
        id: uid(),
        from,
        to: Math.min(c.end, from + LENGTH * c.speed),
        x: 0.5,
        y: 0.5,
        scale: 2,
      };
    change(() => (c.zooms = [...(c.zooms ?? []), z]));
    show(z);
  }
  return (
    <Panel title={translate("寄り", "Zoom")}>
      <div>
        <button onClick={add}>
          {translate("＋ 再生位置から寄る", "＋ Zoom from playhead")}
        </button>
        <button
          disabled={!now}
          onClick={() =>
            change(() => (c.zooms = c.zooms!.filter((z) => z !== now)))
          }
        >
          {translate("寄りを削除", "Delete zoom")}
        </button>
      </div>
      {!!list.length && (
        <div>
          {list.map((z) => (
            <button
              key={z.id}
              className={z === now ? "on" : ""}
              onClick={() => show(z)}
            >
              {Math.max(c.at, toTimeline(z.from)).toFixed(1)}s ×
              {z.scale.toFixed(1)}
            </button>
          ))}
        </div>
      )}
      {now && (
        <>
          <RangeField
            label={translate("寄りの開始（秒）", "Zoom from (s)")}
            min={0}
            step={0.01}
            value={toTimeline(now.from)}
            onChange={(t) =>
              change(
                () =>
                  (now.from = clamp(toSource(t), c.start, now.to - SHORTEST)),
                now.id + "from",
              )
            }
          />
          <RangeField
            label={translate("寄りの終了（秒）", "Zoom until (s)")}
            min={0}
            step={0.01}
            value={toTimeline(now.to)}
            onChange={(t) =>
              change(
                () => (now.to = clamp(toSource(t), now.from + SHORTEST, c.end)),
                now.id + "to",
              )
            }
          />
          {field(now).range("scale", translate("拡大率", "Scale"), 1, 5)}
          {field(now).range("x", translate("中心の横", "Center X"))}
          {field(now).range("y", translate("中心の縦", "Center Y"))}
        </>
      )}
    </Panel>
  );
}
/** タイムラインのクリップに重ねる、寄りの範囲。 */
export function ZoomMarks({ c, zoom }: { c: Clip; zoom: number }) {
  return visibleZooms(c).map((z) => {
    const from = Math.max(z.from, c.start),
      to = Math.min(z.to, c.end);
    return (
      <s
        key={z.id}
        className="zoom"
        style={{
          left: ((from - c.start) / c.speed) * zoom,
          width: ((to - from) / c.speed) * zoom,
        }}
      />
    );
  });
}
