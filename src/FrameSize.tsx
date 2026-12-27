import { useState } from "react";
import { RangeField, SelectField } from "./Inputs";
import { change, frameSize, project, take } from "./model";
import { translate } from "./preferences";
import { MAX_SIDE, MIN_SIDE, refit, side } from "./resize";

const presets = [
  [1920, 1080],
  [1080, 1920],
  [1080, 1080],
  [1080, 1350],
  [3840, 2160],
] as const;
const ratios = ["16:9", "9:16", "1:1", "4:5", "16:9"];
const name = (w: number, h: number) => w + " × " + h;

/** 画面サイズを変え、置いてある映像を同じ見え方に合わせ直す。 */
function resize(w: number, h: number, key = "") {
  const p = project(),
    old = frameSize(p) as [number, number],
    next: [number, number] = [side(w), side(h)];
  change(() => {
    for (const c of p.clips) {
      const t = take(c.take);
      if (t && !t.audioOnly)
        c.transform = refit(c.transform, [t.width, t.height], old, next);
    }
    p.frame = next;
  }, key);
}

export function FrameSize() {
  const p = project(),
    [w, h] = frameSize(p),
    [open, setOpen] = useState(false);
  // 一番奥の行にある、最初の映像。
  const movies = p.clips.filter((c) => {
      const t = take(c.take);
      return t && !t.audioOnly;
    }),
    back = movies.at(-1)?.row,
    first = take(movies.find((c) => c.row === back)?.take ?? "");
  const current = name(side(w), side(h)),
    fixed = presets.findIndex(([a, b]) => a === w && b === h),
    source = first && name(side(first.width), side(first.height));
  const options = [
    ...(source && !presets.some(([a, b]) => name(a, b) === source)
      ? [
          {
            value: source,
            label: translate("映像に合わせる ", "Match video ") + source,
          },
        ]
      : []),
    ...presets.map(([a, b], i) => ({
      value: name(a, b),
      label: ratios[i] + "　" + name(a, b),
    })),
    { value: "custom", label: translate("数値で指定", "Custom") },
  ];
  const custom = open || (fixed < 0 && current !== source);
  return (
    <>
      <SelectField
        label={translate("画面サイズ", "Canvas size")}
        value={custom ? "custom" : current}
        options={options}
        onChange={(value) => {
          setOpen(value === "custom");
          if (value === "custom") return;
          const [a, b] = value.split(" × ").map(Number);
          resize(a, b);
        }}
      />
      {custom && (
        <>
          <RangeField
            label={translate("画面の幅", "Canvas width")}
            min={MIN_SIDE}
            max={MAX_SIDE}
            step={2}
            value={w}
            onChange={(n) => resize(n, h, "frame-w")}
          />
          <RangeField
            label={translate("画面の高さ", "Canvas height")}
            min={MIN_SIDE}
            max={MAX_SIDE}
            step={2}
            value={h}
            onChange={(n) => resize(w, n, "frame-h")}
          />
        </>
      )}
    </>
  );
}
