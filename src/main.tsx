import "./theme.css";
import { RangeField, ColorField, CheckField, SelectField } from "./Inputs";
import { Workspace } from "./Workspace";
import { endGroup } from "./history";
import { translate } from "./preferences";
import { StudioHeader } from "./StudioHeader";
import { useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/m-plus-1/700.css";
import "@fontsource/m-plus-1/900.css";
import "./style.css";
import {
  active,
  change,
  config,
  db,
  render,
  sizes,
  snapshot,
  subscribe,
  total,
  ui,
} from "./model";
import { Editor, Library, Tracks } from "./Editor";
import { field, Panel } from "./Controls";
import { Visual } from "./Visual";
import { Preview, setParam, toggle } from "./Preview";
import { keys, stage } from "./keys";
import type { Param } from "./adMode";
const demoLabels: Record<string, string> = {
  ボールの色: "Ball color",
  効果音: "Sound effects",
  速さ: "Speed",
  テーマ: "Theme",
  海: "Ocean",
  夜: "Night",
};
function gameLabel(label: string) {
  return config.game === "demo"
    ? translate(label, demoLabels[label] ?? label)
    : label;
}
function GameSettings({ params }: { params: Param[] }) {
  if (!params.length) return null;
  return (
    <Panel title={translate("ゲームの設定", "Game settings")}>
      {params.map((p) => {
        const v = db.settings.gameParams[p.key] ?? p.value;
        const label = gameLabel(p.label) + (p.reload ? " ↻" : "");
        const onChange = (value: Param["value"]) => setParam(p, value);
        switch (p.type) {
          case "color":
            return (
              <ColorField
                key={p.key}
                label={label}
                value={String(v)}
                onChange={onChange}
              />
            );
          case "select":
            return (
              <SelectField
                key={p.key}
                label={label}
                value={String(v)}
                options={p.options.map(([value, name]) => ({
                  value,
                  label: gameLabel(name),
                }))}
                onChange={onChange}
              />
            );
          case "bool":
            return (
              <CheckField
                key={p.key}
                label={label}
                value={!!v}
                onChange={onChange}
              />
            );
          case "number":
            return (
              <RangeField
                key={p.key}
                label={label}
                value={Number(v)}
                min={p.min}
                max={p.max}
                step={p.step}
                onChange={onChange}
              />
            );
        }
      })}
      <button
        onClick={() =>
          change(() => {
            db.settings.gameParams = {};
            ui.reload++;
          })
        }
      >
        {translate("既定に戻す", "Reset to defaults")}
      </button>
    </Panel>
  );
}
function Settings({ params, info }: { params: Param[]; info: string }) {
  const s = db.settings,
    f = field(s);
  return (
    <aside>
      <Panel title={translate("ゲーム", "Game")}>
        {config.stage && (
          <div>
            {translate("ステージ", "Stage")}
            <button onClick={() => stage(-1)}>◀</button>
            <input
              type="number"
              min={1}
              value={s.stage}
              onChange={(e) =>
                change(() => (s.stage = Math.max(1, +e.target.value)), "stage")
              }
            />
            <button onClick={() => stage(1)}>▶</button>
          </div>
        )}
        {f.text(
          "params",
          translate("追加の URL パラメータ", "Additional URL parameters"),
        )}
        <button
          onClick={() => {
            ui.reload++;
            render();
          }}
        >
          {translate("↻ 読み込み直す", "↻ Reload")}
        </button>
        <small>{info}</small>
      </Panel>
      <GameSettings params={params} />
      <Panel title={translate("録画", "Record")}>
        {f.select(
          "aspect",
          translate("画面比率", "Aspect ratio"),
          Object.keys(sizes),
        )}
        {f.select("fps", "fps", [60, 30])}
        {f.check(
          "autoAdd",
          translate(
            "録画したらすぐタイムラインに入れる",
            "Automatically add takes to the timeline",
          ),
        )}
      </Panel>
      <Visual />
    </aside>
  );
}
function App() {
  useSyncExternalStore(subscribe, snapshot);
  const [params, setParams] = useState<Param[]>([]),
    [info, setInfo] = useState("");
  return (
    <>
      <StudioHeader />
      <Workspace
        inspector={
          db.edit ? <Editor /> : <Settings params={params} info={info} />
        }
        library={db.edit && <Library />}
        tracks={db.edit && <Tracks />}
        preview={
          <div className="center">
            <Preview params={setParams} info={setInfo} />
            {db.edit && !total() && (
              <p className="empty">
                {translate(
                  "テイクをタイムラインに追加してください",
                  "Add a take to the timeline to start editing.",
                )}
              </p>
            )}
            {!db.edit && (
              <div className="bar">
                <small>
                  {active().name}　/　{db.settings.aspect}　{db.settings.fps}{" "}
                  fps
                </small>
                <button className="record" onClick={toggle}>
                  {ui.busy
                    ? translate("■ 停止", "■ Stop")
                    : translate("● 録画", "● Record")}
                  　<kbd>R</kbd>
                </button>
                <small>{sizes[db.settings.aspect].join(" × ")}</small>
              </div>
            )}
          </div>
        }
      />
    </>
  );
}
document.addEventListener("focusout", endGroup);
window.addEventListener("keydown", keys);
createRoot(document.getElementById("root")!).render(<App />);
