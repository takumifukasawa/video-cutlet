import { expect, test } from "@playwright/test";
import { rippleCut, rippleTime } from "./src/ripple";
import type { Clip } from "./src/model";

const clip = (id: string, at: number, start: number, end: number, more = {}) =>
  ({ id, take: "t", at, start, end, speed: 1, ...more }) as Clip;
const cut = (clips: Clip[], from: number, to: number) => {
  let n = 0;
  return rippleCut(
    clips,
    from,
    to,
    (c, values) => ({ ...c, ...values }),
    () => "new" + ++n,
  );
};

test("区間を全レイヤーから除き、後ろを同じ長さだけ詰める", () => {
  const clips = [
    clip("前", 0, 0, 2),
    clip("区間", 2, 2, 3),
    clip("後", 3, 3, 5),
    clip("またぐ", 1, 0, 6, { speed: 2 }), // 1〜4 秒
    clip("前から入る", 1.5, 0, 1), // 1.5〜2.5 秒
    clip("途中から出る", 2.5, 0, 2), // 2.5〜4.5 秒
    clip("離れた後ろ", 7, 0, 1),
  ];
  const before = structuredClone(clips);
  expect(cut(clips, 2, 3)).toEqual([
    clip("前", 0, 0, 2),
    clip("後", 2, 3, 5),
    clip("またぐ", 1, 0, 2, { speed: 2 }),
    clip("new1", 2, 4, 6, { speed: 2 }),
    clip("前から入る", 1.5, 0, 0.5),
    clip("途中から出る", 2, 0.5, 2),
    clip("離れた後ろ", 6, 0, 1),
  ]);
  expect(clips).toEqual(before);
});

test("ロックしたクリップは動かさず、1 コマ未満の切れ端は残さない", () => {
  const locked = clip("固定", 1, 0, 5, { locked: true });
  expect(cut([locked, clip("端", 1.995, 0, 1.01)], 2, 3)).toEqual([locked]);
});

test("再生位置は映っていた場面に合わせて動く", () => {
  expect([1, 2, 2.5, 3, 5].map((t) => rippleTime(t, 2, 3))).toEqual([
    1, 2, 2, 2, 4,
  ]);
});

test("選んだクリップを削除して詰め、1 回で元に戻せる", async ({ page }) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "削除して詰める" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  const clips = page.locator(".clip"),
    length = page.locator("footer output");
  await expect(length).toContainText("/ 6.0");
  // 1〜2 秒を切り出す。
  await length.click();
  await page.keyboard.press("Home");
  for (const n of [2, 3]) {
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("s");
    await expect(clips).toHaveCount(n);
  }
  const list = () =>
    page.evaluate(async (id) => {
      const data = await (
        await fetch(`projects/${encodeURIComponent(id)}/data/project.json`)
      ).json();
      return data.lines[0].project.clips
        .map((c: Clip) => [c.at, c.start, c.end].map((n) => +n.toFixed(2)))
        .sort((a: number[], b: number[]) => a[0] - b[0]);
    }, id);
  const three = [
    [0, 0, 1],
    [1, 1, 2],
    [2, 2, expect.closeTo(6, 0)],
  ];
  await expect.poll(list).toEqual(three);

  await expect(page.locator(".layer-row")).toHaveCount(1);
  await clips.nth(1).click();
  await page.keyboard.press("Shift+Delete");
  await expect.poll(list).toEqual([
    [0, 0, 1],
    [1, 2, expect.closeTo(6, 0)],
  ]);
  await expect(length).toHaveText(/^1\.00 \/ 5\.0/);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(list).toEqual(three);

  await page.getByRole("button", { name: "削除して詰める" }).click();
  await expect(clips).toHaveCount(2);
});

test("短いクリップでも、中央をつかんで動かせる", async ({ page }) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "短いクリップ" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  const clip = page.locator(".clip");
  await expect(clip).toHaveCount(1);
  // 1 秒 60px。右端を左へ動かし、12px まで短くする。
  const long = (await clip.boundingBox())!;
  await page.mouse.move(long.x + long.width - 5, long.y + 10);
  await page.mouse.down();
  await page.mouse.move(long.x + 100, long.y + 10);
  await page.mouse.move(long.x + 7, long.y + 10);
  await page.mouse.up();
  const short = (await clip.boundingBox())!;
  expect(short.width).toBeLessThan(16);
  await page.mouse.move(short.x + short.width / 2, short.y + 10);
  await page.mouse.down();
  await page.mouse.move(short.x + 40, short.y + 10);
  await page.mouse.move(short.x + short.width / 2 + 60, short.y + 10);
  await page.mouse.up();
  const moved = (await clip.boundingBox())!;
  expect(moved.x - short.x).toBeCloseTo(60, 0);
  expect(moved.width).toBeCloseTo(short.width, 0);
});
