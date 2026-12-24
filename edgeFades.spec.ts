import { expect, test } from "@playwright/test";
import { edgeFades } from "./src/edgeFades";
import type { Clip } from "./src/model";

const clip = (at: number, start: number, end: number, more = {}) =>
  ({ take: "t", at, start, end, speed: 1, volume: 1, ...more }) as Clip;

test("音の途中で切った端にだけフェードを付ける", () => {
  const a = clip(0, 0, 1),
    b = clip(1, 1, 2),
    c = clip(2, 3, 4);
  expect([a, b, c].map((x) => edgeFades(x, [a, b, c]))).toEqual([
    { in: 0, out: 0 },
    { in: 0, out: 0.005 },
    { in: 0.005, out: 0.005 },
  ]);
  // 続きでも、音量・速度・ミュートが違えば切れ目として扱う。
  for (const other of [{ volume: 0.5 }, { speed: 2 }, { muted: true }])
    expect(edgeFades(a, [a, clip(1, 1, 2, other)]).out).toBe(0.005);
  // ごく短いクリップでは両端のフェードを重ねない。
  const short = clip(0, 1, 1.004);
  expect(edgeFades(short, [short])).toEqual({
    in: expect.closeTo(0.002),
    out: expect.closeTo(0.002),
  });
});

// fixtures/time-gray.mp4 には 440 Hz の音が切れ目なく入っている。
test("飛ぶ切れ目だけ音が絞られ、分割しただけの切れ目では続く", async ({
  page,
}) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "切れ目の音" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  const url = `projects/${encodeURIComponent(id)}/data/project.json`;
  await expect
    .poll(() =>
      page.evaluate(
        async (url) =>
          (await (await fetch(url)).json()).lines[0].project.clips.length,
        url,
      ),
    )
    .toBe(1);
  await page.evaluate(async (url) => {
    const data = await (await fetch(url)).json(),
      p = data.lines[0].project,
      [c] = p.clips;
    p.clips = [
      { ...c, id: "a", at: 0, start: 0, end: 1 },
      { ...c, id: "b", at: 1, start: 1, end: 2 },
      { ...c, id: "c", at: 2, start: 3.1, end: 4 },
    ];
    await fetch(url, { method: "PUT", body: JSON.stringify(data) });
  }, url);
  await page.reload();
  await expect(page.locator(".clip")).toHaveCount(3);
  const download = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  /** 切れ目の前後 4 ミリ秒で、最も小さい 2 ミリ秒間の音の強さ。離れた所を 1 とする。 */
  const [split, jump] = await page.evaluate(async () => {
    const href = [...document.querySelectorAll("a")].find(
      (a) => a.download,
    )!.href;
    const ctx = new OfflineAudioContext(1, 48000, 48000),
      data = (
        await ctx.decodeAudioData(await (await fetch(href)).arrayBuffer())
      ).getChannelData(0);
    const level = (t: number, seconds: number) => {
      const part = data.subarray(
        Math.round((t - seconds / 2) * 48000),
        Math.round((t + seconds / 2) * 48000),
      );
      return Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length);
    };
    return [1, 2].map(
      (at) =>
        Math.min(
          ...Array.from({ length: 17 }, (_, i) =>
            level(at + (i - 8) / 2000, 0.002),
          ),
        ) / level(0.5, 0.2),
    );
  });
  expect(split).toBeGreaterThan(0.75);
  expect(jump).toBeLessThan(0.4);
});
