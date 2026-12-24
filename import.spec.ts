import { test, expect } from "@playwright/test";
import { frameLength, nextSample, splitRuns } from "./src/takeAudio";

test("時刻の丸めは続けて置き、隙間は保つ", () => {
  expect(nextSample(null, 480, 48000)).toBe(480);
  expect(nextSample(1024, 1050, 48000)).toBe(1024);
  expect(nextSample(1024, 1000, 48000)).toBe(1024);
  expect(nextSample(1024, 1024 + 960, 48000)).toBe(1984);

  // ミリ秒に丸めた時刻（MKV など）は 1 つの区間として扱う。
  const frame = 1024 / 48000,
    rounded = Array.from(
      { length: 500 },
      (_, i) => Math.round(i * frame * 1000) / 1000,
    );
  expect(frameLength(rounded, [960, 1024, 2048], 48000)).toBe(frame);
  expect(splitRuns(rounded, frame)).toEqual([{ first: 0, count: 500 }]);
  // 隙間があれば、その前後で分ける。
  expect(splitRuns([0, frame, 0.5, 0.5 + frame], frame)).toEqual([
    { first: 0, count: 2 },
    { first: 2, count: 2 },
  ]);
  // わずかな遅れでも、たまって許容差を超えたら合わせ直す。
  const slow = rounded.map((t) => t * 1.002);
  expect(splitRuns(slow, frame).length).toBeGreaterThan(1);
});

// 1.5 秒の映像を 3 回つないだ素材。音声は毎回 0.25 秒遅れて始まり、約 0.8 秒で途切れる。
// 音が鳴るのは 0.25、1.75、3.25 秒。
test("音声の遅れと隙間を保って書き出す", async ({ page }) => {
  // studio.spec.ts と同時に走るため、専用のプロジェクトを使う。
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "音声の隙間" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  const input = page.locator(".library input[type=file]");
  for (const type of [".mov", ".mkv", "video/webm"])
    expect(await input.getAttribute("accept")).toContain(type);
  await input.setInputFiles("fixtures/audio-gaps.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  const beeps = async () => {
    const download = page.waitForEvent("download", { timeout: 30000 });
    await page.getByText("MP4 を書き出す").click();
    await download;
    return page.evaluate(async () => {
      const url = [...document.querySelectorAll("a")].find(
        (a) => a.download,
      )!.href;
      const ctx = new OfflineAudioContext(1, 48000, 48000);
      const data = (
        await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
      ).getChannelData(0);
      const found: number[] = [];
      let last = -Infinity;
      data.forEach((v, i) => {
        if (Math.abs(v) < 0.15) return;
        if (i - last > 9600) found.push(i / 48000);
        last = i;
      });
      return found;
    });
  };
  const near = (actual: number[], expected: number[]) => {
    expect(actual).toHaveLength(expected.length);
    actual.forEach((t, i) =>
      expect(Math.abs(t - expected[i])).toBeLessThan(0.017),
    );
  };
  near(await beeps(), [0.25, 1.75, 3.25]);
  // 1 秒で分割して前半を消しても、残りの音は動かない。
  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("s");
  await expect(page.locator(".clip")).toHaveCount(2);
  await page.locator(".layer-row").first().locator(".layer-name").click();
  await page.keyboard.press("Delete");
  await expect(page.locator(".clip")).toHaveCount(1);
  near(await beeps(), [1.75, 3.25]);
  // 書き出しに使ったファイルは、最後の 1 つだけ残る。
  const files = () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory(),
        names: string[] = [];
      for await (const name of (
        await root.getDirectoryHandle("exports")
      ).keys())
        names.push(name);
      return names.length;
    });
  await expect.poll(files).toBe(1);
});
