import { expect, test, type Locator, type Page } from "@playwright/test";
import { barOf, dragRange, itemsAt, rippleItems } from "./src/itemRange";

test("区間の境目で切り替わり、指定が無ければ常に出る", () => {
  const items = [{ id: "常に" }, { id: "前", to: 2 }, { id: "後", from: 2 }];
  const at = (t: number) => itemsAt(items, t).map((i) => i.id);
  expect(at(0)).toEqual(["常に", "前"]);
  expect(at(1.999)).toEqual(["常に", "前"]);
  expect(at(2)).toEqual(["常に", "後"]);
});

test("移動は長さを保ち、端のドラッグは反対の端を越えない", () => {
  const range = { from: 2, to: 4 };
  expect(dragRange(range, undefined, 1, 10)).toEqual({ from: 3, to: 5 });
  expect(dragRange(range, undefined, -5, 10)).toEqual({ to: 2 });
  expect(dragRange(range, "left", 9, 10).from).toBeCloseTo(3.95);
  expect(dragRange(range, "right", -9, 10).to).toBeCloseTo(2.05);
  // 最後まで伸ばすと、動画の長さが変わっても最後まで出る指定になる。
  expect(dragRange(range, "right", 6, 10)).toEqual({ from: 2 });
  expect(dragRange({}, "left", 3, 10)).toEqual({ from: 3 });
  expect(
    dragRange(range, undefined, 0.95, 10, { edges: [3], zoom: 60 }),
  ).toEqual({ from: 3, to: 5 });
  expect(barOf({ from: 12 }, 10)).toEqual({ from: 12, to: 12.05 });
});

test("削除して詰めると、区間も同じだけ詰まる", () => {
  const items = [
    { id: "常に" },
    { id: "前", from: 0.5, to: 1 },
    { id: "またぐ", from: 1, to: 5 },
    { id: "中", from: 2.2, to: 2.8 },
    { id: "後", from: 4 },
  ];
  expect(rippleItems(items, 2, 3)).toEqual([
    { id: "常に" },
    { id: "前", from: 0.5, to: 1 },
    { id: "またぐ", from: 1, to: 4 },
    { id: "後", from: 3, to: undefined },
  ]);
});

async function open(page: Page) {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "表示区間" }),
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

test("図形の区間をタイムラインで決め、プレビューと書き出しで一致する", async ({
  page,
}) => {
  await open(page);
  await page.getByText("＋ 図形").click();
  const bar = page.locator(".item-bar");
  await expect(bar).toHaveCount(1);
  // 1 秒は 60px。左端を 2 秒、右端を 4 秒まで動かす。
  const drag = async (edge: string, dx: number) => {
    const b = (await bar.locator(`[data-edge=${edge}]`).boundingBox())!;
    await page.mouse.move(b.x + 4, b.y + 8);
    await page.mouse.down();
    await page.mouse.move(b.x + 4 + dx / 2, b.y + 8);
    await page.mouse.move(b.x + 4 + dx, b.y + 8);
    await page.mouse.up();
  };
  await drag("left", 120);
  await drag("right", -120);
  const value = async (l: Locator) =>
    Number(await l.getAttribute("aria-valuenow"));
  const from = page.getByRole("spinbutton", { name: "表示の開始（秒）" }),
    to = page.getByRole("spinbutton", { name: "表示の終了（秒）" });
  await expect.poll(() => value(from)).toBeCloseTo(2, 1);
  await expect.poll(() => value(to)).toBeCloseTo(4, 1);

  // 赤い図形が中央に見えるか。素材は灰色なので、赤と緑の差で分かる。
  const red = () =>
    page
      .locator(".area canvas")
      .first()
      .evaluate((c: HTMLCanvasElement) => {
        const [r, g] = c
          .getContext("2d")!
          .getImageData(c.width / 2, c.height / 2, 1, 1).data;
        return r - g > 60;
      });
  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  for (const shown of [false, false, true, true, false]) {
    await expect.poll(red).toBe(shown);
    await page.keyboard.press("Shift+ArrowRight");
  }

  const download = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  const seen = await page.evaluate(async () => {
    const video = document.createElement("video"),
      c = document.createElement("canvas"),
      g = c.getContext("2d")!,
      found: boolean[] = [];
    video.src = [...document.querySelectorAll("a")].find(
      (a) => a.download,
    )!.href;
    await new Promise((done) => (video.onloadeddata = done));
    for (const t of [0.5, 1.9, 2.1, 3.8, 4.2, 5.5]) {
      await new Promise((done) => {
        video.onseeked = done;
        video.currentTime = t;
      });
      g.drawImage(video, 0, 0, 100, 100);
      const [r, green] = g.getImageData(50, 50, 1, 1).data;
      found.push(r - green > 60);
    }
    return found;
  });
  expect(seen).toEqual([false, false, true, true, false, false]);

  // 行を選んで Delete で消し、元に戻せる。
  await page.locator(".item-row .layer-name").click();
  await page.keyboard.press("Delete");
  await expect(bar).toHaveCount(0);
  await expect(page.locator(".clip")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(bar).toHaveCount(1);
});
