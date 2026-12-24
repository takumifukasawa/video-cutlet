type Vec = [number, number];
const limit = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
// 四角が欠けずに見える余白と、角の外側の回転用の矢印まで見える余白（px）。
const HANDLE = 8,
  ARROW = 20;

/**
 * 変形枠の四隅のハンドルを置く位置。画面の周囲 margin まで見えるものとする。
 * 見えている角が 1 つでもあれば、四隅とも実際の角に置く（見えない角はプレビューの縁で隠れる）。
 * 四隅とも見えないときだけ、操作できるように中心と結ぶ線に沿って見える範囲へ戻す。
 */
export function placeHandles(
  center: Vec,
  corners: Vec[],
  size: Vec,
  margin: Vec,
): Vec[] {
  const visible = corners.some((corner) =>
    [0, 1].every(
      (k) =>
        corner[k] >= HANDLE - margin[k] &&
        corner[k] <= size[k] + margin[k] - HANDLE,
    ),
  );
  if (visible) return corners;
  return corners.map((corner) => pullBack(center, corner, size, margin));
}

/** 縦横を別々に寄せると回転した枠の線から外れて見えるため、中心と結ぶ線に沿って戻す。 */
function pullBack(center: Vec, corner: Vec, size: Vec, margin: Vec): Vec {
  const min = margin.map((m) => ARROW - m),
    max = margin.map((m, k) => size[k] + m - ARROW);
  // 中心も外にあるときは、見える範囲の縁から角へ向かう。
  const from = center.map((v, k) => limit(v, min[k], max[k]));
  let t = 1;
  for (const k of [0, 1]) {
    const d = corner[k] - from[k];
    if (d) t = Math.min(t, ((d > 0 ? max[k] : min[k]) - from[k]) / d);
  }
  t = Math.max(0, t);
  return [
    from[0] + (corner[0] - from[0]) * t,
    from[1] + (corner[1] - from[1]) * t,
  ];
}

/** 中心から見たハンドルの向き（度、右が 0、時計回り）に合う拡大縮小のカーソル。 */
export function scaleCursor(deg: number) {
  const names = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"];
  return names[((Math.round(deg / 45) % 4) + 4) % 4];
}
