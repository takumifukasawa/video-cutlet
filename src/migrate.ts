/**
 * project.json の保存形式。形式を変えるときは VERSION を上げ、steps に 1 段分の変換を足す。
 * 保存済みのデータを扱うため、model.ts の型や初期値には依存させない。
 */
export const VERSION = 5;
type Data = Record<string, any>;
const steps: ((data: Data) => void)[] = [
  // 0 → 1: version の無い形式。クリップの配置、変形、出力サイズの欠けを補う。
  (data) => {
    for (const { project: p } of data.lines) {
      p.visual.zoom ??= 1;
      p.visual.rotation ??= 0;
      let at = 0;
      for (const c of p.clips) {
        c.at ??= at;
        c.volume ??= 1;
        c.opacity ??= 1;
        at = c.at + (c.end - c.start) / c.speed;
      }
      const first = data.takes.find((t: Data) => t.id === p.clips[0]?.take);
      p.frame ??=
        first && !first.audioOnly ? [first.width, first.height] : null;
    }
  },
  // 1 → 2: タイムライン共通の変形を各クリップへ写す。visual の値は録画画面用に残す。
  (data) => {
    for (const { project: p } of data.lines)
      for (const c of p.clips) {
        const { game, zoom, rotation, radius, shadow } = p.visual;
        const t = data.takes.find((t: Data) => t.id === c.take);
        c.transform = { game: [...game], zoom, rotation };
        // 角丸と影は枠の形に付くため、使っていれば枠を変えない。
        if (!t || t.audioOnly || !p.frame || radius || shadow) continue;
        // 枠を映像の範囲に合わせる。余白を除くだけなので見た目は変わらない。
        const [x, y, a, b] = game,
          [w, h] = p.frame,
          f = Math.min((a * w) / t.width, (b * h) / t.height),
          dx = a * w - t.width * f,
          dy = b * h - t.height * f;
        if (dx >= 2 || dy >= 2)
          c.transform.game = [
            x + dx / 2 / w,
            y + dy / 2 / h,
            a - dx / w,
            b - dy / h,
          ];
      }
  },
  // 2 → 3: 文字・手・角丸の寸法を、画面の px から、短い辺を 1600 とした値に直す。
  (data) => {
    const sizes: Record<string, number> = { "9:16": 1080 };
    for (const { project: p } of data.lines) {
      const short = p.frame
          ? Math.min(...p.frame)
          : (sizes[data.settings?.aspect] ?? 1600),
        convert = (o: Data | undefined, keys: string[]) => {
          for (const key of keys)
            if (o?.[key]) o[key] = Math.round((o[key] * 160000) / short) / 100;
        };
      convert(p.visual, ["radius"]);
      convert(p.visual.hand, ["size"]);
      for (const i of p.visual.items ?? []) convert(i, ["size", "strokeWidth"]);
    }
  },
  // 3 → 4: 図形に、傾きとモザイクのマスの大きさを補う。
  (data) => {
    for (const { project: p } of data.lines)
      for (const { shape } of p.visual.items ?? [])
        if (shape) {
          shape.angle ??= 0;
          shape.block ??= 48;
        }
  },
  // 4 → 5: 重なり順を行で持つ。それまでは 1 つにつき 1 行で、文字・画像・図形は必ず映像の手前だった。
  (data) => {
    for (const { project: p } of data.lines) {
      const items = p.visual.items ?? [];
      for (const o of [...p.clips, ...items]) o.row = o.id;
      p.tracks = [...[...items].reverse(), ...p.clips].map((o: Data) => o.id);
    }
  },
];
/** 元のデータは変更しない。対応していない新しい形式なら null を返す。 */
export function migrate(stored: unknown): Data | null {
  const data = structuredClone(stored) as Data;
  const from = data.version ?? 0;
  if (from > VERSION) return null;
  for (let v = from; v < VERSION; v++) steps[v](data);
  data.version = VERSION;
  return data;
}
