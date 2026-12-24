import { itemsAt, rippleItems, type ItemRange } from "./itemRange";

/** 字幕の 1 件。時刻はタイムラインの秒。 */
export type Cue = { id: string; from: number; to: number; text: string };
type WithCues = ItemRange & { text: string; cues?: Cue[] };

/** UTF-8 と UTF-16 のほか、日本語の古い字幕に多い Shift_JIS を読む。 */
export function decodeText(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("shift_jis").decode(bytes);
  }
}

const TIME = String.raw`(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})`,
  RANGE = new RegExp(String.raw`^\s*${TIME}\s*-->\s*${TIME}`),
  seconds = ([h, m, s, ms]: string[]) =>
    Number(h ?? 0) * 3600 +
    Number(m) * 60 +
    Number(s) +
    Number(ms.padEnd(3, "0")) / 1000;

/** SRT を読む。時刻の誤りと空の字幕は飛ばし、その件数を返す。文字の装飾は外す。 */
export function parseSrt(source: string, uid: () => string) {
  const lines = source.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/),
    starts = lines.flatMap((l, n) => (l.includes("-->") ? [n] : [])),
    cues: Cue[] = [];
  starts.forEach((n, k) => {
    const m = RANGE.exec(lines[n]);
    if (!m) return;
    let end = starts[k + 1] ?? lines.length;
    // 次の字幕の番号の行は、本文に含めない。
    if (k + 1 < starts.length && /^\s*\d+\s*$/.test(lines[end - 1])) end--;
    const text = lines
        .slice(n + 1, end)
        .join("\n")
        .replace(/<\/?[a-z][^>]*>|\{\\[^}]*\}/gi, "")
        .trim(),
      from = seconds(m.slice(1, 5)),
      to = seconds(m.slice(5, 9));
    if (text && to > from) cues.push({ id: uid(), from, to, text });
  });
  cues.sort((a, b) => a.from - b.from);
  return { cues, skipped: starts.length - cues.length };
}

/** その時刻に出すもの。字幕は、その時刻の本文に置き換える。 */
export const shownItems = <T extends WithCues>(items: T[], t: number): T[] =>
  itemsAt(items, t).flatMap((i) => {
    if (!i.cues) return [i];
    const now = itemsAt(i.cues, t);
    return now.length
      ? [{ ...i, text: now.map((c) => c.text).join("\n") }]
      : [];
  });

/** 「削除して詰める」を字幕の 1 件ずつにも当てる。 */
export const rippleVisual = <T extends WithCues>(
  items: T[],
  from: number,
  to: number,
) =>
  rippleItems(items, from, to).map((i) =>
    i.cues ? { ...i, cues: rippleItems(i.cues, from, to) } : i,
  );

let segmenter: Intl.Segmenter | undefined;
/** 幅に収まるように、単語の切れ目で折り返す。行頭に句読点を置かない。 */
export function wrap(
  text: string,
  max: number,
  measure: (s: string) => number,
) {
  segmenter ??= new Intl.Segmenter("ja", { granularity: "word" });
  return text.split("\n").flatMap((line) => {
    if (measure(line) <= max) return [line];
    const out: string[] = [];
    let now = "";
    for (const { segment } of segmenter!.segment(line)) {
      // 1 語で幅を超えるものは、文字の単位で折り返す。
      for (const part of measure(segment) > max ? [...segment] : [segment]) {
        if (
          now.trim() &&
          measure((now + part).trimEnd()) > max &&
          !/^[、。，．！？!?,.)」』】]/.test(part)
        ) {
          out.push(now.trim());
          now = "";
        }
        now += part;
      }
    }
    return now.trim() ? [...out, now.trim()] : out;
  });
}
