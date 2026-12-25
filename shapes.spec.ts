import { expect, test, type Page } from "@playwright/test";
import { shapeSize } from "./src/shapes";

test("傾けた図形と矢印の頭を含めて囲む", () => {
  const shape = { w: 400, h: 100, round: 0, alpha: 1, angle: 0, block: 48 };
  expect(shapeSize({ ...shape, kind: "rect" })).toEqual({ w: 400, h: 100 });
  const turned = shapeSize({ ...shape, kind: "rect", angle: -90 });
  expect(turned.w).toBeCloseTo(100);
  expect(turned.h).toBeCloseTo(400);
  expect(shapeSize({ ...shape, kind: "arrow", h: 20 }).h).toBe(80);
});

async function open(page: Page) {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "隠す・示す" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
}
/** 320×240 での (x, y) から右へ n 点の赤の値。 */
const row = (page: Page, x: number, y: number, n: number) =>
  page
    .locator(".area canvas")
    .first()
    .evaluate(
      (c: HTMLCanvasElement, [x, y, n]) =>
        [...c.getContext("2d")!.getImageData(x, y, n, 1).data].filter(
          (_, i) => i % 4 === 0,
        ),
      [x, y, n],
    );
const spread = (v: number[]) => Math.max(...v) - Math.min(...v);

test("モザイクは下にある文字を粗いマスにし、動きを付けても消えない", async ({
  page,
}) => {
  await open(page);
  // 中央に細かい模様の文字を置き、その上にモザイクを重ねる。
  await page.getByText("＋ 文字").click();
  const text = page.locator("textarea").first();
  await text.fill("|||||||||||||||");
  const y = page.getByRole("spinbutton", { name: "縦", exact: true });
  await y.last().focus();
  await y.last().press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("50");
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => spread(await row(page, 150, 120, 20)))
    .toBeGreaterThan(150);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const area = async () =>
    mean(
      (
        await Promise.all(
          Array.from({ length: 21 }, (_, i) => row(page, 130, 110 + i, 60)),
        )
      ).flat(),
    );
  // フォントが届くと文字の形が変わる。届いて描き直されるまで待つ。
  await page.evaluate(() => document.fonts.ready);
  let before = NaN;
  await expect
    .poll(async () => {
      const last = before;
      before = await area();
      return Math.abs(before - last);
    })
    .toBeLessThan(0.5);
  await page.getByRole("button", { name: "＋ モザイク" }).click();
  // マスは 48 / 1600 × 240 = 7px ほど。1 マスの中は同じ色になる。
  const same = async () => {
    const v = await row(page, 130, 120, 60);
    return v.filter((n, i) => i && n !== v[i - 1]).length;
  };
  await expect.poll(same).toBeLessThan(12);
  // 一部の点を拾うのではなく、色の平均になっている。
  expect(Math.abs((await area()) - before)).toBeLessThan(12);
  await expect(page.getByLabel("動き")).toHaveCount(0);
  // モザイクの外（上端より上）は変わらない。
  const outside = await row(page, 130, 60, 20);
  expect(spread(outside)).toBeLessThan(6);

  // 画面の端にかかっても、元の絵が透けない。
  const width = page.getByRole("spinbutton", { name: "図形の幅" });
  await width.focus();
  await width.press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("3000");
  await page.keyboard.press("Enter");
  await expect.poll(same).toBeLessThan(12);
  expect(spread(await row(page, 0, 120, 6))).toBeLessThan(3);
});

test("矢印は指定した向きに描かれる", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "＋ 矢印" }).click();
  // 赤い部分の、左右それぞれの高さ。頭のある側が高い。
  const heights = () =>
    page
      .locator(".area canvas")
      .first()
      .evaluate((c: HTMLCanvasElement) => {
        const { data } = c.getContext("2d")!.getImageData(0, 0, 320, 240),
          high = (x: number) => {
            let n = 0;
            for (let y = 0; y < 240; y++) {
              const i = (y * 320 + x) * 4;
              if (data[i] - data[i + 1] > 60) n++;
            }
            return n;
          };
        return [high(125), high(194)];
      });
  await expect
    .poll(async () => {
      const [left, right] = await heights();
      return right > left + 4 && left > 0;
    })
    .toBe(true);
  const angle = page.getByRole("spinbutton", { name: "傾き (°)" });
  await angle.focus();
  await angle.press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("180");
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => {
      const [left, right] = await heights();
      return left > right + 4 && right > 0;
    })
    .toBe(true);
});

test("タップ印は再生位置から 1 秒だけ出て、輪が広がって消える", async ({
  page,
}) => {
  await open(page);
  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowRight");
  await page.getByRole("button", { name: "＋ タップ印" }).click();
  await expect(page.getByLabel("動き")).toHaveCount(0);
  /** 中央から左右へ、灰色の素材より明るい部分の広がり。 */
  const reach = async () => {
    const v = await row(page, 130, 120, 60),
      base = v[0];
    return v.filter((n) => n > base + 15).length;
  };
  await expect.poll(reach).toBeGreaterThan(8);
  const first = await reach();
  await page.locator("footer output").click();
  // 0.3 秒後は輪が外にあり、0.7 秒後は消えている。
  for (let n = 0; n < 18; n++) await page.keyboard.press("ArrowRight");
  const edge = async () => {
    const v = await row(page, 130, 120, 60);
    return v.findIndex((n) => n > v[0] + 15);
  };
  await expect.poll(edge).toBeGreaterThan(0);
  expect(30 - (await edge())).toBeGreaterThan(first / 2 + 2);
  for (let n = 0; n < 24; n++) await page.keyboard.press("ArrowRight");
  await expect.poll(reach).toBe(0);
  const bar = page.locator(".item-bar");
  expect((await bar.boundingBox())!.width).toBeCloseTo(60, 0);
});
