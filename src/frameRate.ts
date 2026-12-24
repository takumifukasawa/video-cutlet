/** 速さを測るときに続けて見るコマの間隔の数。 */
const RUN = 15;

/**
 * 映像が最も速く動いている部分の 1 秒あたりのコマ数。
 * 可変 fps の画面収録は、画面が止まっている間のコマを省くため、全体の平均では低く出る。
 */
export function peakRate(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b),
    count = Math.min(RUN, sorted.length - 1);
  let shortest = Infinity;
  for (let i = count; count > 0 && i < sorted.length; i++)
    shortest = Math.min(shortest, sorted[i] - sorted[i - count]);
  return shortest > 0 && shortest < Infinity
    ? Math.round((count / shortest) * 100) / 100
    : undefined;
}

/** 素材の速さに合う、書き出しの fps。 */
export const outputFps = (rate: number) => (rate > 45 ? 60 : 30);
