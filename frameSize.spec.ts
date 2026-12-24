import { expect, test, type Page } from "@playwright/test";
import { refit, side } from "./src/resize";

const full = (game: number[]) => ({ game, zoom: 1, rotation: 0 });

test("画面サイズを変えても、映像の収まり方と中心を保つ", () => {
  const round = (t: { game: number[] }) => t.game.map((n) => +n.toFixed(4));
  // 縦長の映像を画面いっぱいに置いた状態から 16:9 にすると、高さに合わせて中央に収まる。
  const wide = refit(
    full([0, 0, 1, 1]),
    [1080, 1920],
    [1080, 1920],
    [1920, 1080],
  );
  expect(round(wide)).toEqual([0.3418, 0, 0.3164, 1]);
  // 元の大きさに戻すと、元の配置に戻る。
  expect(round(refit(wide, [1080, 1920], [1920, 1080], [1080, 1920]))).toEqual([
    0, 0, 1, 1,
  ]);
  // 半分の大きさで右下に置いた映像は、半分のまま右下に残る。倍率と回転は変えない。
  const small = refit(
    { game: [0.5, 0.5, 0.5, 0.5], zoom: 1.5, rotation: 20 },
    [1600, 900],
    [1600, 900],
    [1000, 1000],
  );
  expect(round(small)).toEqual([0.5, 0.6094, 0.5, 0.2813]);
  expect(small).toMatchObject({ zoom: 1.5, rotation: 20 });
  expect([1, 101, 1080, 99999].map(side)).toEqual([16, 102, 1080, 7680]);
});

async function open(page: Page, title: string) {
  await page.goto("./projects.html");
  const id = await page.evaluate(async (title) => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    return ((await response.json()) as { id: string }).id;
  }, title);
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
}
const size = (page: Page) => page.getByRole("combobox", { name: "画面サイズ" });
const out = (page: Page) =>
  page
    .locator(".area canvas")
    .first()
    .evaluate((c: HTMLCanvasElement) => [c.width, c.height]);
/** 書き出して、映像の寸法とファイルの中の形式名を返す。 */
async function exported(page: Page) {
  const download = page.waitForEvent("download", { timeout: 60000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  return page.evaluate(async () => {
    const href = [...document.querySelectorAll("a")].find(
        (a) => a.download,
      )!.href,
      video = document.createElement("video");
    video.src = href;
    await new Promise((done, fail) => {
      video.onloadedmetadata = done;
      video.onerror = fail;
    });
    const head = await (await fetch(href)).blob();
    const text = await head.slice(0, 1e6).text();
    return {
      size: [video.videoWidth, video.videoHeight],
      codec: text.match(/avc1|hvc1|hev1/)?.[0],
    };
  });
}

test("画面サイズを選び、映像を中央に収めて書き出す", async ({ page }) => {
  await open(page, "画面サイズ");
  await expect(size(page)).toHaveValue("320 × 240");
  await size(page).selectOption("1920 × 1080");
  await expect.poll(() => out(page)).toEqual([1920, 1080]);
  // 4:3 の映像は左右が余り、中央に収まる。
  const levels = () =>
    page
      .locator(".area canvas")
      .first()
      .evaluate((c: HTMLCanvasElement) =>
        [100, 960, 1820].map(
          (x) => c.getContext("2d")!.getImageData(x, 540, 1, 1).data[0] > 40,
        ),
      );
  await expect.poll(levels).toEqual([false, true, false]);
  await page.getByLabel("書き出すサイズ").selectOption({
    label: "画面サイズと同じ",
  });
  expect(await exported(page)).toEqual({ size: [1920, 1080], codec: "avc1" });

  // 数値で指定する。1 回の undo で前の大きさに戻る。
  await size(page).selectOption("custom");
  const width = page.getByRole("spinbutton", { name: "画面の幅" });
  await width.focus();
  await width.press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("1000");
  await page.keyboard.press("Enter");
  await expect.poll(() => out(page)).toEqual([1000, 1080]);
  await page.locator("footer output").click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => out(page)).toEqual([1920, 1080]);
});

test("H.264 で扱えない大きさは HEVC で書き出す", async ({ page }) => {
  await open(page, "大きな画面");
  // 時間を抑えるため、0.2 秒だけにする。
  const url = await page.evaluate(
    () =>
      `projects/${encodeURIComponent(new URL(location.href).searchParams.get("project")!)}/data/project.json`,
  );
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
      p = data.lines[0].project;
    p.clips[0].end = 0.2;
    p.frame = [5120, 2880];
    p.scale = 1;
    p.fps = 30;
    await fetch(url, { method: "PUT", body: JSON.stringify(data) });
  }, url);
  await page.reload();
  await expect.poll(() => out(page)).toEqual([5120, 2880]);
  expect(await exported(page)).toEqual({ size: [5120, 2880], codec: "hvc1" });
  await expect(page.locator("header [role=status]")).toContainText("HEVC");
});
