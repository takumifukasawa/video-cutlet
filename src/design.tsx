import { snapAt } from "./snap";
import { LayerTransform } from "./LayerTransform";
import { Transform, type TransformValue } from "./Transform";
import { useState, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { CheckField, ColorField, RangeField, SelectField } from "./Inputs";
import "./theme.css";
import "./style.css";
import { syncInputTheme } from "./inputTheme";
import { Slider } from "./Inputs";
import "./design.css";

const colors = {
  base: "背景",
  panel: "パネル",
  raised: "ボタン",
  field: "入力面",
  line: "境界",
  ink: "本文",
  muted: "補足",
  accent: "選択",
  error: "入力エラー",
  clip: "クリップ",
  playhead: "再生位置",
};
const sizes = {
  "text-body": "本文",
  "text-small": "補足",
  "header-height": "ヘッダー",
  "pane-height": "パネル見出し",
  "space-inline": "横の間隔",
  "space-row": "行の間隔",
  "radius-control": "角丸",
  "chevron-size": "開閉矢印",
  "button-padding": "ボタンの余白",
  "input-padding": "入力欄の余白",
};
function FieldStates() {
  const [text, setText] = useState("12G");
  const invalid = !/^#?[a-f\d]{6}$/i.test(text);
  return (
    <>
      <h2>入力欄の状態</h2>
      <div className="field-states">
        <label>
          通常
          <input defaultValue="動画 1" />
        </label>
        <label>
          読み取り専用
          <input readOnly value="素材 01" />
        </label>
        <div>
          <label>
            HEX 入力
            <input
              value={text}
              aria-invalid={invalid}
              aria-describedby={invalid ? "hex-help" : undefined}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          {invalid && (
            <small id="hex-help" className="field-error">
              6 桁の16進数で指定（例 #FFCC66）
            </small>
          )}
        </div>
        <div>
          <label>
            無効
            <input disabled value="動画 1" />
          </label>
        </div>
      </div>
      <p>
        通常の欄にマウスを重ねると背景が明るくなり、クリックや Tab
        でフォーカスすると枠が表示されます。
      </p>
    </>
  );
}

function Samples({ english }: { english: boolean }) {
  const [name, rename] = useState<string>();
  const [fps, setFps] = useState(60);
  const [volume, setVolume] = useState(75);
  const [enabled, check] = useState(true);
  const [color, setColor] = useState("#ffcc66");
  return (
    <>
      <details open>
        <summary>{english ? "Video settings" : "動画の設定"}</summary>
        <section>
          <label>
            {english ? "Video name" : "動画名"}
            <input
              value={name ?? (english ? "Video 1" : "動画 1")}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <SelectField
            label={english ? "Frame rate" : "フレームレート"}
            options={[60, 30, 24].map((value) => ({
              value,
              label: value + " fps",
            }))}
            value={fps}
            onChange={setFps}
          />
          <ColorField
            label={english ? "Text color" : "文字色"}
            value={color}
            onChange={setColor}
          />
        </section>
      </details>
      <details open>
        <summary>{english ? "Audio" : "音声"}</summary>
        <section>
          <RangeField
            label={english ? "Volume" : "音量"}
            value={volume}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={setVolume}
          />
          <CheckField
            label={english ? "Sound effects" : "効果音"}
            value={enabled}
            onChange={check}
          />
        </section>
      </details>
    </>
  );
}
function AudioComparison({ english }: { english: boolean }) {
  const [volume, setVolume] = useState(75);
  const [effects, setEffects] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const level = {
    label: english ? "Volume" : "音量",
    value: volume,
    onChange: setVolume,
    disabled,
  };
  const toggle = {
    label: english ? "Sound effects" : "効果音",
    value: effects,
    onChange: setEffects,
    disabled,
  };
  const bounds = { min: 0, max: 100, step: 1 };
  return (
    <div className="comparison" id="comparison">
      <h2>
        音声の操作を比較
        <CheckField
          label="無効状態を表示"
          value={disabled}
          onChange={setDisabled}
        />
      </h2>
      <div className="examples" lang={english ? "en" : "ja"}>
        <div role="group" aria-label="変更前" className="sample">
          <div className="comparison-title">変更前</div>
          <section>
            <label>
              {level.label}
              <Slider
                {...bounds}
                disabled={disabled}
                value={volume}
                onChange={(e) => setVolume(e.target.valueAsNumber)}
              />
              <output>{volume}%</output>
            </label>
            <label>
              <input
                type="checkbox"
                checked={effects}
                disabled={disabled}
                onChange={(e) => setEffects(e.target.checked)}
              />
              {toggle.label}
            </label>
          </section>
        </div>
        <div role="group" aria-label="現行" className="sample">
          <div className="comparison-title">現行 · vernia-ui</div>
          <section>
            <RangeField {...level} {...bounds} unit="%" />
            <CheckField {...toggle} />
          </section>
        </div>
      </div>
      <p>
        左右の値は連動します。現行の音量を左右にドラッグし、ドラッグ中に下へ移動すると細かく調整できます。
      </p>
    </div>
  );
}

function Guide() {
  const [density, setDensity] = useState("Standard");
  const [english, setEnglish] = useState(false);
  const [theme, setTheme] = useState("steel");
  const [version, reset] = useState(0);
  useLayoutEffect(syncInputTheme, [theme, density]);
  const css = getComputedStyle(document.documentElement);
  const token = (key: string) => css.getPropertyValue("--" + key).trim();
  return (
    <>
      <header>
        <a href="./">スタジオに戻る</a>
        <div className="grow" />
        {["Steel", "Copper"].map((name) => (
          <button
            key={name}
            aria-pressed={theme === name.toLowerCase()}
            className={theme === name.toLowerCase() ? "on" : ""}
            onClick={() => {
              document.documentElement.dataset.theme = name.toLowerCase();
              setTheme(name.toLowerCase());
            }}
          >
            {name}
          </button>
        ))}
      </header>
      <main>
        <div className="guide-switches">
          <h1>デザインガイド</h1>
          <button onClick={() => reset(version + 1)}>初期値に戻す</button>
        </div>
        <p>
          録画と編集で使う共通部品を実寸で確認できます。ここでの変更はプロジェクトや設定に保存されません。
        </p>
        <div className="guide-switches">
          <div role="group" aria-label="表示密度">
            表示密度
            {["Compact", "Standard", "Comfortable"].map((mode) => (
              <button
                key={mode}
                aria-pressed={density === mode}
                className={density === mode ? "on" : ""}
                onClick={() => {
                  document.documentElement.dataset.density = mode.toLowerCase();
                  setDensity(mode);
                }}
              >
                {mode}
              </button>
            ))}
          </div>
          <div role="group" aria-label="見本の言語">
            見本の言語
            {["日本語", "English"].map((name, i) => (
              <button
                key={name}
                aria-pressed={english === !!i}
                className={english === !!i ? "on" : ""}
                onClick={() => setEnglish(!!i)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        <AudioComparison key={version} english={english} />
        <h2>配色</h2>
        <div className="palette">
          {Object.entries(colors).map(([key, title]) => (
            <div key={key}>
              <div style={{ background: token(key) }} />
              {title}
              <code>{token(key)}</code>
            </div>
          ))}
        </div>
        <div className="examples">
          <div>
            <h2>操作見本</h2>
            <div className="sample" lang={english ? "en" : "ja"}>
              <div className="sample-title">
                {english ? "Inspector" : "インスペクター"}
              </div>
              <Samples key={version} english={english} />
            </div>
            <p>見出しで開閉し、文字色から HEX と RGB を編集できます。</p>
            <FieldStates key={version} />
            <h2>ボタンの状態</h2>
            <div className="actions" inert>
              <button>通常</button>
              <button className="primary">主操作</button>
              <button className="on">選択中</button>
              <button className="danger">削除確認</button>
              <button disabled>無効</button>
            </div>
          </div>
          <div>
            <h2>
              文字と寸法 <small>{density}</small>
            </h2>
            <div className="dimensions">
              {Object.entries(sizes).map(([key, title]) => (
                <div key={key}>
                  <span>{title}</span>
                  <code>--{key}</code>
                  <b>{token(key)}</b>
                </div>
              ))}
            </div>
            <p>本文の行高は 1.35、ボタンは 1.25。見出しは太さで区別します。</p>
          </div>
        </div>
        <SnapComparison />
        <TransformComparison />
        <LayerTransformExample />
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Guide />);

function TransformComparison() {
  const [v, set] = useState<TransformValue>({
    game: [0, 0, 1, 1],
    zoom: 0.65,
    rotation: 0,
  });
  return (
    <div className="transform-demo">
      <h2>動画の直接操作</h2>
      <section>
        {["横", "縦", "倍率", "回転 (°)"].map((label, i) => (
          <RangeField
            key={label}
            label={label}
            min={[-100, -100, 10, -180][i]}
            max={[100, 100, 400, 180][i]}
            step={1}
            value={Math.round(
              [v.game[0] * 100, v.game[1] * 100, v.zoom * 100, v.rotation][i],
            )}
            onChange={(n) => {
              const game = [...v.game];
              if (i < 2) game[i] = n / 100;
              set({
                ...v,
                game,
                zoom: i === 2 ? n / 100 : v.zoom,
                rotation: i === 3 ? n : v.rotation,
              });
            }}
          />
        ))}
      </section>
      <div className="screen" style={{ width: 240, height: 180 }}>
        <Transform
          value={v}
          onChange={set}
          width={240}
          height={180}
          labels={{ move: "移動", scale: "拡大縮小", rotate: "回転" }}
        />
      </div>
    </div>
  );
}

function LayerTransformExample() {
  const [selected, select] = useState("");
  const [layers, set] = useState([
    {
      id: "手前",
      value: { game: [0.55, 0.1, 0.35, 0.35], zoom: 1, rotation: 0 },
    },
    { id: "奥", value: { game: [0, 0, 1, 1], zoom: 0.8, rotation: 0 } },
  ]);
  return (
    <div className="layer-demo">
      <h2>動画レイヤーごとの操作</h2>
      <p>
        クリックで一番手前のレイヤーを選び、枠の中をドラッグして動かします。
        <br />
        選択中: {selected || "なし"}
      </p>
      <div className="screen" style={{ width: 240, height: 180 }}>
        {[...layers]
          .reverse()
          .map(({ id, value: { game, zoom, rotation } }) => (
            <span
              key={id}
              style={{
                left: game[0] * 240,
                top: game[1] * 180,
                width: game[2] * 240,
                height: game[3] * 180,
                transform: `rotate(${rotation}deg) scale(${zoom})`,
              }}
            >
              {id}
            </span>
          ))}
        <LayerTransform
          layers={layers}
          selected={selected}
          onSelect={select}
          onChange={(id, value) =>
            set((old) => old.map((l) => (l.id === id ? { id, value } : l)))
          }
          width={240}
          height={180}
          labels={{ move: "移動", scale: "拡大縮小", rotate: "回転" }}
        />
      </div>
    </div>
  );
}

function SnapComparison() {
  const [x, setX] = useState(95);
  return (
    <div className="transform-demo">
      <h2>クリップの移動</h2>
      <p>
        幅 40px のクリップを動かして、100〜180px のクリップの両端に合わせます。
      </p>
      <RangeField
        label="左端 (px)"
        min={0}
        max={200}
        step={1}
        value={x}
        onChange={setX}
      />
      <p>
        通常 {x}px ／ Shift {snapAt(x, 40, [100, 180], 1)}px
      </p>
    </div>
  );
}
