/**
 * project.json の保存形式。形式を変えるときは VERSION を上げ、steps に 1 段分の変換を足す。
 * 保存済みのデータを扱うため、model.ts の型や初期値には依存させない。
 */
export const VERSION = 1;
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
