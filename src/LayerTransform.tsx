import { layerAt, layerLines, type TransformValue } from "./layerGeometry";
import { Transform } from "./Transform";
import type { ComponentProps } from "react";

export type TransformLayer = { id: string; value: TransformValue };
/**
 * 動画レイヤーを 1 つずつ動かす変形枠。layers は手前から並べる。
 * 枠は選んだレイヤーに出す。選んだものが layers に無ければ一番手前に出し、押したときに選ぶ。
 * 枠の中のドラッグは重なり順によらずそのレイヤーを動かし、クリックはその位置で一番手前のレイヤーを選ぶ。
 */
export function LayerTransform({
  layers,
  selected,
  onSelect,
  onChange,
  ...rest
}: {
  layers: TransformLayer[];
  selected: string;
  onSelect: (id: string) => void;
  onChange: (id: string, next: TransformValue) => void;
} & Pick<
  ComponentProps<typeof Transform>,
  "width" | "height" | "margin" | "labels"
>) {
  const current = layers.find((l) => l.id === selected) ?? layers[0];
  if (!current) return null;
  const size: [number, number] = [rest.width, rest.height];
  const target = (layer: TransformLayer) => ({
    value: layer.value,
    lines: layerLines(
      layers.filter((l) => l !== layer).map((l) => l.value),
      size,
    ),
    onStart: () => {
      if (layer.id !== selected) onSelect(layer.id);
    },
    onChange: (next: TransformValue) => onChange(layer.id, next),
  });
  return (
    <Transform
      {...rest}
      {...target(current)}
      pick={(point) => {
        const layer = layerAt(layers, point, size);
        return layer && target(layer);
      }}
    />
  );
}
