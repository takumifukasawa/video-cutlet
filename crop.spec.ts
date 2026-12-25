import { expect, test, type Page } from "@playwright/test";
import { fromKept, placeKept, toKept } from "./src/crop";
import { viewAt } from "./src/clipZoom";
import { inside } from "./src/mosaicFollow";

const size: [number, number] = [1600, 900];

test("切り取った範囲の枠と映像の枠を相互に変換する", () => {
  const crop = { left: 0.2, top: 0.1, right: 0.4, bottom: 0 },
    value = { game: [0.1, 0.2, 0.5, 0.6], zoom: 1.5, rotation: 30 },
    back = fromKept(toKept(value, crop, size), crop, size);
  value.game.forEach((n, i) => expect(back.game[i]).toBeCloseTo(n));
  expect(toKept(value, undefined, size)).toBe(value);
  // 左半分を残すと、枠は元の枠の左半分になる。
  const half = { left: 0, top: 0, right: 0.5, bottom: 0 };
  toKept({ game: [0, 0, 1, 1], zoom: 1, rotation: 0 }, half, size).game.forEach(
    (n, i) => expect(n).toBeCloseTo([0, 0, 0.5, 1][i]),
  );
});

test("残す範囲を画面に収める、または余白なく埋める", () => {
  const crop = { left: 0, top: 0, right: 0.5, bottom: 0 };
  for (const [cover, zoom] of [
    [false, 1],
    [true, 2],
  ] as const) {
    const v = placeKept([0, 0, 1, 1], crop, size, cover),
      { game } = toKept(v, crop, size);
    expect(v.zoom).toBe(zoom);
    expect(game[0] + game[2] / 2).toBeCloseTo(0.5);
    expect(game[1] + game[3] / 2).toBeCloseTo(0.5);
  }
  // 上下に余白のある横長の映像は、余白が消えるまで拡大する。
  expect(placeKept([0, 0.25, 1, 0.5], undefined, size, true).zoom).toBe(2);
});

test("寄っても、切り取った部分は見えない", () => {
  const crop = { left: 0, top: 0.2, right: 0.3, bottom: 0 },
    zoom = { id: "z", from: 0, to: 10, scale: 3 };
  for (const [x, y] of [
    [0, 0],
    [1, 1],
  ]) {
    const v = viewAt({ zooms: [{ ...zoom, x, y }], speed: 1, crop }, 5)!;
    // 残す範囲の端に映る、映像の中の位置。
    const at = (edge: number, c: number) => c + (edge - 0.5) / v.k;
    expect(at(0, v.x)).toBeGreaterThan(-1e-9);
    expect(at(0.7, v.x)).toBeLessThan(0.7 + 1e-9);
    expect(at(0.2, v.y)).toBeGreaterThan(0.2 - 1e-9);
    expect(at(1, v.y)).toBeLessThan(1 + 1e-9);
  }
  expect(inside(crop, [0.5, 0.1])).toBe(false);
  expect(inside(crop, [0.5, 0.5])).toBe(true);
});

async function open(page: Page) {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "切り取り" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  for (let n = 0; n < 3; n++) await page.keyboard.press("Shift+ArrowRight");
}
async function type(page: Page, name: string, value: string) {
  const input = page.getByRole("spinbutton", { name, exact: true });
  await input.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(value);
  await page.keyboard.press("Enter");
  await expect(input).toHaveAttribute("aria-valuenow", value);
}
/** 画面の横の位置（比率）ごとの明るさ。 */
const levels = (page: Page, at: number[]) =>
  page
    .locator(".area canvas")
    .evaluate(
      (el: HTMLCanvasElement, at) =>
        at.map(
          (x) =>
            el
              .getContext("2d")!
              .getImageData(x * (el.width - 1), el.height / 2, 1, 1).data[1],
        ),
      at,
    );

test("切り取って余白を作り、ぼかすか埋めて、書き出す", async ({ page }) => {
  await open(page);
  // 背景色は暗い（緑の値 20）。3 秒の素材はそれより明るい灰色。
  const middle = async () => (await levels(page, [0.5]))[0];
  await expect.poll(middle).toBeGreaterThan(60);
  const gray = await middle();
  await type(page, "左を切る", "25");
  await type(page, "右を切る", "25");
  const near = (n: number) => Math.abs(n - gray) < 12;
  const seen = async () => (await levels(page, [0.1, 0.5, 0.9])).map(near);
  await expect.poll(seen).toEqual([false, true, false]);
  // 変形枠は、残した範囲に付く。
  const screen = (await page.locator(".area canvas").boundingBox())!,
    frame = (await page.locator(".video-frame").boundingBox())!;
  expect(frame.width / screen.width).toBeCloseTo(0.5, 1);

  await page.getByText("余白を映像のぼかしで埋める").click();
  await expect.poll(seen).toEqual([true, true, true]);
  const download = page.waitForEvent("download", { timeout: 60000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  const exported = await page.evaluate(async () => {
    const video = document.createElement("video");
    video.muted = true;
    video.src = [...document.querySelectorAll("a")].find(
      (a) => a.download,
    )!.href;
    await new Promise((done) => (video.onloadeddata = done));
    video.currentTime = 3;
    await new Promise((done) => (video.onseeked = done));
    const el = document.createElement("canvas");
    el.width = video.videoWidth;
    el.height = video.videoHeight;
    const g = el.getContext("2d")!;
    g.drawImage(video, 0, 0);
    return [0.1, 0.5].map(
      (x) => g.getImageData(x * el.width, el.height / 2, 1, 1).data[1],
    );
  });
  expect(Math.abs(exported[0] - exported[1])).toBeLessThan(12);

  await page.getByText("余白を映像のぼかしで埋める").click();
  await expect.poll(seen).toEqual([false, true, false]);
  await page.getByRole("button", { name: "埋める", exact: true }).click();
  await expect.poll(seen).toEqual([true, true, true]);
  await page.getByRole("button", { name: "全面", exact: true }).click();
  await expect.poll(seen).toEqual([false, true, false]);
});

test("配置モードで、図形の大きさを角のドラッグで変える", async ({ page }) => {
  await open(page);
  await page.getByText("＋ 図形").click();
  const handles = page.locator(".shape-handles i");
  await expect(handles).toHaveCount(0);
  await page.getByRole("button", { name: "配置モード" }).click();
  await expect(handles).toHaveCount(4);
  const center = async (n: number) => {
    const b = (await handles.nth(n).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const value = async (name: string) =>
    Number(
      await page
        .getByRole("spinbutton", { name, exact: true })
        .getAttribute("aria-valuenow"),
    );
  const before = [await value("図形の幅"), await value("図形の高さ")];
  const [x, y] = await center(3),
    [left, top] = await center(0);
  // 右下の角を外へ動かすと、中心を保ったまま両側へ広がる。
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y + 20, { steps: 4 });
  await page.mouse.up();
  expect((await center(3))[0]).toBeCloseTo(x + 30, -0.5);
  expect((await center(0))[0]).toBeCloseTo(left - 30, -0.5);
  expect((await center(0))[1]).toBeCloseTo(top - 20, -0.5);
  expect(await value("図形の幅")).toBeGreaterThan(before[0]);
  await page.keyboard.press("ControlOrMeta+z");
  expect([await value("図形の幅"), await value("図形の高さ")]).toEqual(before);

  // 矢印は、端のドラッグで長さと向きが変わる。
  await page.getByRole("button", { name: "＋ 矢印" }).click();
  await expect(handles).toHaveCount(2);
  const [ax, ay] = await center(0),
    [bx, by] = await center(1),
    half = (bx - ax) / 2;
  await page.mouse.move(bx, by);
  await page.mouse.down();
  await page.mouse.move(ax + half, ay + half, { steps: 6 });
  await page.mouse.up();
  expect(await value("傾き (°)")).toBeCloseTo(90, -0.5);
  expect(await value("長さ")).toBeCloseTo(600, -1.5);
});
