// プレビューで Shift を押している間のスナップ。座標は画面の左上を原点にした px。
type Vec = [number, number];
/** 縦線（x）と横線（y）の位置。 */
export type Lines = { x: number[]; y: number[] };
const DISTANCE = 8,
  AXES = ["x", "y"] as const;
export const noLines: Lines = { x: [], y: [] };

export const screenLines = ([w, h]: Vec): Lines => ({
  x: [0, w / 2, w],
  y: [0, h / 2, h],
});

/** 回転した枠を囲む、画面に平行な長方形の幅と高さの半分。 */
export function extent(a: number, b: number, rotation: number): Vec {
  const angle = (rotation * Math.PI) / 180,
    cos = Math.abs(Math.cos(angle)),
    sin = Math.abs(Math.sin(angle));
  return [a * cos + b * sin, a * sin + b * cos];
}

/** 両端と中央のうち、線に最も近いものを合わせる。guides は合った線。 */
export function snapMove(center: Vec, half: Vec, lines: Lines) {
  const guides: Lines = { x: [], y: [] };
  const next = AXES.map((axis, k) => {
    const points = [0, -half[k], half[k]];
    let best = 0,
      distance = Infinity;
    for (const line of lines[axis])
      for (const p of points) {
        const delta = line - (center[k] + p);
        if (Math.abs(delta) < distance - 1e-6) {
          best = delta;
          distance = Math.abs(delta);
        }
      }
    if (distance > DISTANCE) return center[k];
    const v = center[k] + best;
    guides[axis] = [
      ...new Set(
        lines[axis].filter((line) =>
          points.some((p) => Math.abs(v + p - line) < 0.5),
        ),
      ),
    ];
    return v;
  }) as Vec;
  return { center: next, guides };
}

/**
 * 枠の端が画面の端に届く倍率か 100% に合わせる。half は倍率 1 のときの extent、
 * reach は倍率 1 のときの中心から角までの距離（角の動きを画面上の px で測るため）。
 */
export function snapZoom(
  zoom: number,
  center: Vec,
  half: Vec,
  size: Vec,
  reach: number,
) {
  const fits = [0, 1].flatMap((k) =>
    [center[k], size[k] - center[k]].map((d) => d / half[k]),
  );
  let next = zoom,
    distance = DISTANCE;
  for (const z of [1, ...fits]) {
    const delta = Math.abs(z - zoom) * reach;
    if (z >= 0.1 && z <= 4 && delta < distance) {
      next = z;
      distance = delta;
    }
  }
  const guides: Lines = { x: [], y: [] };
  if (distance < DISTANCE)
    AXES.forEach((axis, k) => {
      guides[axis] = [0, size[k]].filter((line) =>
        [-1, 1].some(
          (s) => Math.abs(center[k] + s * half[k] * next - line) < 0.5,
        ),
      );
    });
  return { zoom: next, guides };
}

/** 15° 刻み。-180° は 180° と同じ向きなので -180 に揃える。 */
export function snapRotation(deg: number) {
  const r = Math.round(deg / 15) * 15;
  return ((((r + 180) % 360) + 360) % 360) - 180;
}
