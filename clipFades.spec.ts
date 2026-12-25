import { expect, test } from "@playwright/test";
import { clipFades, fadeAt } from "./src/clipFades";
import { edgeFades } from "./src/edgeFades";
import type { Clip } from "./src/model";
import { rippleCut } from "./src/ripple";

const clip = (more = {}) =>
  ({
    id: "c",
    take: "t",
    at: 1,
    start: 0,
    end: 4,
    speed: 1,
    volume: 1,
    ...more,
  }) as Clip;

test("フェードの長さはタイムラインの秒で、クリップより長ければ縮める", () => {
  const c = clip({ fadeIn: 1, fadeOut: 2 });
  expect([1, 1.5, 2, 3, 4, 5].map((t) => fadeAt(c, t))).toEqual([
    0, 0.5, 1, 1, 0.5, 0,
  ]);
  // 2 倍速で 2 秒になったクリップに、合わせて 4 秒のフェード。
  expect(clipFades(clip({ speed: 2, fadeIn: 1, fadeOut: 3 }))).toEqual({
    in: 0.5,
    out: 1.5,
  });
  expect(fadeAt(clip(), 1)).toBe(1);
});

test("音のフェードは指定を優先し、続きのクリップでも効く", () => {
  const a = clip({ end: 1, fadeOut: 0.5 }),
    b = clip({ at: 2, start: 1, end: 2 });
  expect(edgeFades(a, [a, b])).toEqual({ in: 0, out: 0.5 });
  expect(edgeFades(b, [a, b])).toEqual({ in: 0.005, out: 0.005 });
});

test("削除して詰めたとき、切った端のフェードだけを外す", () => {
  const cut = (c: Clip, from: number, to: number) =>
    rippleCut(
      [c],
      from,
      to,
      (c, v) => ({ ...c, ...v }),
      () => "新",
    ).map((c) => [c.fadeIn, c.fadeOut]);
  const c = clip({ fadeIn: 1, fadeOut: 2 });
  expect(cut(c, 2, 3)).toEqual([
    [1, undefined],
    [undefined, 2],
  ]);
  // 端が触れているだけなら外さない。計算の誤差も許す。
  expect(cut(c, 5 - 1e-9, 6)).toEqual([[1, 2]]);
  expect(cut(c, 0, 1 + 1e-9)).toEqual([[1, 2]]);
});

test("画面で付けたフェードが、プレビューと書き出しの映像と音に効く", async ({
  page,
}) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "フェード" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  await page.locator(".layer-row .layer-name").click();
  const set = async (name: string, value: string) => {
    const field = page.getByRole("spinbutton", { name });
    await field.focus();
    await field.press("Enter");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type(value);
    await page.keyboard.press("Enter");
    await expect(field).toHaveAttribute("aria-valuenow", value);
  };
  await set("フェードアウト（秒）", "2");
  await expect(page.locator(".clip .fade.out")).toHaveCount(1);
  await expect(page.locator(".clip .fade.in")).toHaveCount(0);

  // 素材は時刻とともに明るくなる。終わりの直前では、背景の暗い色に近づく。
  const gray = () =>
    page
      .locator(".area canvas")
      .first()
      .evaluate(
        (c: HTMLCanvasElement) =>
          c.getContext("2d")!.getImageData(c.width / 2, c.height / 2, 1, 1)
            .data[0],
      );
  await page.locator("footer output").click();
  await page.keyboard.press("End");
  await expect.poll(gray).toBeLessThan(30);
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await expect.poll(gray).toBeGreaterThan(60);

  const download = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  const { d, levels, grays } = await page.evaluate(async () => {
    const href = [...document.querySelectorAll("a")].find(
        (a) => a.download,
      )!.href,
      ctx = new OfflineAudioContext(1, 48000, 48000),
      sound = await ctx.decodeAudioData(
        await (await fetch(href)).arrayBuffer(),
      ),
      data = sound.getChannelData(0),
      level = (t: number) => {
        const part = data.subarray((t - 0.05) * 48000, (t + 0.05) * 48000);
        return Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length);
      },
      video = document.createElement("video"),
      g = document.createElement("canvas").getContext("2d")!,
      grays: number[] = [];
    video.src = href;
    await new Promise((done) => (video.onloadeddata = done));
    const d = video.duration;
    for (const t of [d - 2.1, d - 0.1]) {
      await new Promise((done) => {
        video.onseeked = done;
        video.currentTime = t;
      });
      g.drawImage(video, 0, 0, 100, 100);
      grays.push(g.getImageData(50, 50, 1, 1).data[0]);
    }
    return {
      d,
      grays,
      levels: [d - 1, d - 0.5].map((t) => level(t) / level(1)),
    };
  });
  expect(d).toBeGreaterThan(5);
  expect(levels[0]).toBeCloseTo(0.5, 1);
  expect(levels[1]).toBeCloseTo(0.25, 1);
  expect(grays[0]).toBeGreaterThan(60);
  expect(grays[1]).toBeLessThan(40);

  // 分割すると、切った所にはフェードが付かない。
  await page.getByText("分割 S").click();
  await expect(page.locator(".clip")).toHaveCount(2);
  await expect(page.locator(".clip .fade.out")).toHaveCount(1);
});
