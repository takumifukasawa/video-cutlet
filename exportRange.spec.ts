import { expect, test } from "@playwright/test";
import { exportFrames, rippleRange } from "./src/exportRange";

test("範囲をコマの番号に直す", () => {
  expect(exportFrames(undefined, 6, 30)).toEqual({
    first: 0,
    last: 180,
    all: 180,
  });
  expect(exportFrames({ from: 1, to: 2.5 }, 6, 30)).toMatchObject({
    first: 30,
    last: 75,
  });
  // 動画が短くなったときは、終わりまで。開始も過ぎたら書き出せない。
  expect(exportFrames({ from: 1, to: 9 }, 6, 30)).toMatchObject({ last: 180 });
  expect(exportFrames({ from: 7, to: 9 }, 6, 30)).toBeNull();
  // 範囲は最短でも 0.05 秒。30 fps では 2 コマになる。
  expect(exportFrames({ from: 1, to: 1.001 }, 6, 30)).toMatchObject({
    first: 30,
    last: 32,
  });
});

test("削除して詰めると、範囲も詰まる", () => {
  expect(rippleRange({ from: 1, to: 5 }, 2, 3)).toEqual({ from: 1, to: 4 });
  expect(rippleRange({ from: 2.2, to: 2.8 }, 2, 3)).toBeUndefined();
  expect(rippleRange({ from: 4 }, 2, 3)).toEqual({ from: 3, to: undefined });
  expect(rippleRange(undefined, 2, 3)).toBeUndefined();
});

test("指定した範囲だけを、映像と音をそろえて書き出す", async ({ page }) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "書き出し範囲" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);

  /** 書き出して、長さ、指定した時刻の明るさ、音の始まりを調べる。 */
  async function run(times: number[]) {
    const download = page.waitForEvent("download", { timeout: 30000 });
    await page.getByText("MP4 を書き出す").click();
    await download;
    return page.evaluate(async (times) => {
      const href = [...document.querySelectorAll("a")].find(
          (a) => a.download,
        )!.href,
        sound = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(
          await (await fetch(href)).arrayBuffer(),
        ),
        data = sound.getChannelData(0),
        video = document.createElement("video"),
        g = document.createElement("canvas").getContext("2d")!,
        grays: number[] = [];
      video.src = href;
      await new Promise((done) => (video.onloadeddata = done));
      for (const t of times) {
        await new Promise((done) => {
          video.onseeked = done;
          video.currentTime = t;
        });
        g.drawImage(video, 0, 0, 100, 100);
        grays.push(g.getImageData(50, 50, 1, 1).data[0]);
      }
      return {
        d: video.duration,
        sound: sound.duration,
        start: data.findIndex((v) => Math.abs(v) > 0.02) / 48000,
        grays,
      };
    }, times);
  }
  const whole = await run([2.25, 3.25]);

  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  const panel = page.locator("details", { hasText: "MP4 を書き出す" });
  await panel.getByText("再生位置から").click();
  await page.locator("footer output").click();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await panel.getByText("再生位置まで").click();
  await expect(page.locator(".unexported")).toHaveCount(2);
  const part = await run([0.25, 1.25]);
  expect(part.d).toBeCloseTo(2, 1);
  expect(part.sound).toBeCloseTo(2, 1);
  expect(part.start).toBeLessThan(0.02);
  part.grays.forEach((v, i) =>
    expect(Math.abs(v - whole.grays[i])).toBeLessThan(4),
  );
  expect(part.grays[1]).toBeGreaterThan(part.grays[0]);

  await panel.getByText("全体", { exact: true }).click();
  await expect(page.locator(".unexported")).toHaveCount(0);
});
