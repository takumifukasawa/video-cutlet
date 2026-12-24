type Vec = [number, number];
const limit = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
// 四角が欠けずに見える余白と、角の外側の回転用の矢印まで見える余白（px）。
const HANDLE = 8,
  ARROW = 20;

/**
 * 変形枠の角のハンドルを置く位置。画面の周囲 margin まで見えるものとし、その中の角はそのまま返す。
 * 外に出た角は中心と結ぶ線に沿って戻す。縦横を別々に寄せると、回転した枠の線から外れて見える。
 */
export function placeHandle(
  center: Vec,
  corner: Vec,
  size: Vec,
  margin: Vec,
): Vec {
  const inside = [0, 1].every(
    (k) =>
      corner[k] >= HANDLE - margin[k] &&
      corner[k] <= size[k] + margin[k] - HANDLE,
  );
  if (inside) return corner;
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
