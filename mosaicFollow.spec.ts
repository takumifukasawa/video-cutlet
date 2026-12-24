import { expect, test } from "@playwright/test";
import { followZoom } from "./src/mosaicFollow";

const layer = {
  cx: 500,
  cy: 500,
  angle: 0,
  zoom: 1,
  left: 0,
  top: 0,
  fw: 1000,
  fh: 1000,
};
const view = { x: 0.25, y: 0.5, k: 2 };

test("モザイクは、下の映像の寄りと同じだけ動いて拡大される", () => {
  expect(followZoom([layer], 300, 500)).toEqual({ x: 300, y: 500, k: 1 });
  // 映像の 0.3 の位置は、0.25 を中心に 2 倍に寄ると 0.6 に見える。
  const to = followZoom([{ ...layer, view }], 300, 500);
  expect(to.x).toBeCloseTo(600);
  expect(to).toMatchObject({ y: 500, k: 2 });
  // 90 度回した映像では、画面の縦に動く。
  const turned = followZoom([{ ...layer, angle: Math.PI / 2, view }], 500, 300);
  expect(turned.x).toBeCloseTo(500);
  expect(turned.y).toBeCloseTo(600);
  // 手前に寄っていない映像があれば、それに合わせる。
  const small = { ...layer, left: 200, fw: 200, top: 400, fh: 200 };
  expect(followZoom([small, { ...layer, view }], 300, 500).k).toBe(1);
  expect(followZoom([small, { ...layer, view }], 700, 500).k).toBe(2);
});

test("寄っている間も、隠した場所がモザイクの外に出ない", async ({ page }) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "寄りとモザイク" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/audio-gaps.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  const url = `projects/${encodeURIComponent(id)}/data/project.json`,
    read = () => page.evaluate(async (url) => (await fetch(url)).json(), url);
  await page.getByRole("button", { name: "＋ モザイク" }).click();
  await expect
    .poll(async () => (await read()).lines[0].project.visual.items.length)
    .toBe(1);
  // 赤と緑の境目（横 1/6）にモザイクを置き、左下へ寄る。境目がマスの境と重ならないよう、1 マスで覆う。
  const data = await read(),
    p = data.lines[0].project;
  Object.assign(p.visual.items[0], { x: 1 / 6, y: 0.9 });
  Object.assign(p.visual.items[0].shape, { w: 300, h: 200, block: 300 });
  p.clips[0].zooms = [{ id: "z", from: 1, to: 3, x: 0.2, y: 0.9, scale: 2 }];
  await page.evaluate(
    ([url, body]) => fetch(url, { method: "PUT", body }),
    [url, JSON.stringify(data)],
  );
  await page.reload();
  await expect(page.locator(".clip")).toHaveCount(1);
  /** 縦 90% の行で、赤から緑へ切り替わる境目がくっきり見えるか。 */
  const sharp = () =>
    page
      .locator(".area canvas")
      .first()
      .evaluate((c: HTMLCanvasElement) => {
        const y = Math.round(c.height * 0.85),
          { data } = c.getContext("2d")!.getImageData(0, y, c.width, 1),
          at = (x: number) => data[x * 4] - data[x * 4 + 1];
        // 右側の紫と水色の境目も同じ条件に当たるため、左半分だけを見る。
        for (let x = 4; x < c.width / 2; x++)
          if (at(x - 4) > 200 && at(x) < -150) return true;
        return false;
      });
  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  await expect.poll(sharp).toBe(false);
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await page.waitForTimeout(500);
  expect(await sharp()).toBe(false);
  // モザイクを消すと境目が見えるので、上の検査は効いている。
  await page
    .getByRole("button", { name: "非表示", exact: true })
    .first()
    .click();
  await expect.poll(sharp).toBe(true);
});
