import { expect, test, type Page } from "@playwright/test";
import { fits, room, rowAt, tidyRows, type Rows } from "./src/rows";

const clip = (id: string, row: string | undefined, at: number, length = 1) => ({
  id,
  row,
  at,
  start: 0,
  end: length,
  speed: 1,
});
const state = (p: Rows) => ({
  tracks: p.tracks,
  clips: p.clips.map((c) => [c.id, c.row]),
  items: p.visual.items.map((i) => [i.id, i.row]),
});
function tidy(p: Rows) {
  let n = 0;
  tidyRows(p, () => "new" + ++n);
  return state(p);
}

test("重なったものを上の新しい行へ移し、空の行を除く", () => {
  const p: Rows = {
    tracks: ["empty", "a", "b"],
    clips: [
      clip("copy", "a", 0),
      clip("1", "a", 0),
      clip("2", "a", 1),
      clip("3", "b", 0),
    ],
    visual: { items: [{ id: "t", row: "b", from: 2, to: 3 }] },
  };
  const first = tidy(p);
  expect(first).toEqual({
    tracks: ["new1", "a", "b"],
    clips: [
      ["copy", "new1"],
      ["1", "a"],
      ["2", "a"],
      ["3", "b"],
    ],
    items: [["t", "b"]],
  });
  // 揃っているものは変えない。
  expect(tidy(p)).toEqual(first);
  // 行の無いクリップは手前のクリップの上、文字は一番上に置く。
  p.tracks.unshift("top");
  p.visual.items.push({ id: "u", row: "top" }, { id: "v" });
  p.clips.push(clip("4", undefined, 5));
  const ids = ["c-row", "v-row"];
  tidyRows(p, () => ids.shift()!);
  expect(state(p)).toEqual({
    tracks: ["v-row", "top", "c-row", "new1", "a", "b"],
    clips: expect.anything(),
    items: expect.anything(),
  });
});

test("行の空きと、縦の位置が指す行を求める", () => {
  const p: Rows = {
    tracks: ["a"],
    clips: [clip("1", "a", 1), clip("2", "a", 3)],
    visual: { items: [{ id: "t", row: "a", from: 5, to: 6 }] },
  };
  expect(room(p, p.clips[1])).toEqual([2, 5]);
  expect(room(p, p.clips[0])).toEqual([0, 3]);
  expect(fits(p, "a", clip("x", "a", 2))).toBe(true);
  expect(fits(p, "a", clip("x", "a", 2.5))).toBe(false);
  // 終わりを決めていない文字は、後ろがすべて埋まる。
  expect(fits(p, "a", { id: "u", from: 0 })).toBe(false);

  const rects = [0, 40, 80].map((top) => ({ top, bottom: top + 36 }));
  expect(rowAt(rects, 35, 0)).toEqual({ index: 0, between: false });
  expect(rowAt(rects, 60, 0)).toEqual({ index: 1, between: false });
  expect(rowAt(rects, 74, 0)).toEqual({ index: 2, between: true });
  expect(rowAt(rects, 200, 0)).toEqual({ index: 3, between: true });
  expect(rowAt(rects, -9, 2)).toEqual({ index: 0, between: true });
});

async function open(page: Page) {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "行" }),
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
}
async function drag(page: Page, from: number[], to: number[]) {
  await page.mouse.move(from[0], from[1]);
  await page.mouse.down();
  await page.mouse.move(to[0], to[1], { steps: 5 });
  await page.mouse.up();
}
const middle = async (page: Page, selector: string, n = 0) => {
  const b = (await page.locator(selector).nth(n).boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2, b.width, b.height];
};

test("分割したクリップは同じ行に残り、重ねると新しい行に移る", async ({
  page,
}) => {
  await open(page);
  const rows = page.locator(".layer-row"),
    clips = page.locator(".clip");
  for (const n of [2, 3]) {
    await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.press("s");
    await expect(clips).toHaveCount(n);
  }
  await expect(rows).toHaveCount(1);
  // 2 つ目を後ろへ重ねると上の行に出て、離れた所まで動かすと同じ行に戻る。
  const [x, y] = await middle(page, ".clip", 1);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 4 });
  await expect(rows).toHaveCount(2);
  await page.mouse.move(x + 400, y, { steps: 4 });
  await expect(rows).toHaveCount(1);
  await page.mouse.up();
  // 右端を伸ばしても、同じ行の隣で止まる。
  const first = (await clips.first().boundingBox())!;
  await drag(
    page,
    [first.x + first.width - 3, y],
    [first.x + first.width + 200, y],
  );
  await expect(rows).toHaveCount(1);
  const [a, b] = await clips.evaluateAll((els) =>
    els
      .map((el) => el.getBoundingClientRect())
      .sort((a, b) => a.left - b.left)
      .map((r) => [r.left, r.right]),
  );
  expect(a[1]).toBeCloseTo(b[0], 0);
  expect(a[1] - a[0]).toBeGreaterThan(100);
  // 行の名前を押すと、再生位置にあるクリップが選ばれる。
  await rows.locator(".layer-name").click();
  await expect(page.locator(".clip.chosen")).toHaveCount(1);
});

test("図形を映像の後ろへ動かすと隠れ、書き出しにも当たる", async ({ page }) => {
  await open(page);
  await page.getByText("＋ 図形").click();
  /** 画面の中央の、赤と緑の差。素材は灰色、図形は赤。 */
  const red = () =>
    page.locator(".area canvas").evaluate((el: HTMLCanvasElement) => {
      const [r, g] = el
        .getContext("2d")!
        .getImageData(el.width / 2, el.height / 2, 1, 1).data;
      return r - g;
    });
  await expect.poll(red).toBeGreaterThan(80);
  const order = () =>
    page
      .locator("[data-row]")
      .evaluateAll((els) => els.map((el) => el.className.split(" ")[0]));
  expect(await order()).toEqual(["item-row", "layer-row"]);
  const [x, y] = await middle(page, ".item-bar"),
    [, below] = await middle(page, ".layer-row");
  await drag(page, [x, y], [x, below]);
  expect(await order()).toEqual(["layer-row", "item-row"]);
  await expect.poll(red).toBeLessThan(20);

  const download = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  const exported = await page.evaluate(async () => {
    const video = document.createElement("video");
    video.muted = true;
    video.src = [...document.querySelectorAll("a")].find(
      (a) => a.download,
    )!.href;
    await new Promise((done) => (video.onloadeddata = done));
    const el = document.createElement("canvas");
    el.width = video.videoWidth;
    el.height = video.videoHeight;
    const g = el.getContext("2d")!;
    g.drawImage(video, 0, 0);
    const [r, green] = g.getImageData(el.width / 2, el.height / 2, 1, 1).data;
    return r - green;
  });
  expect(exported).toBeLessThan(20);

  // 行の名前を縦にドラッグしても戻せる。1 回の undo で元の並びになる。
  await page.locator("footer output").click();
  const [lx, ly] = await middle(page, ".item-row .layer-name"),
    [, top] = await middle(page, ".layer-row");
  await drag(page, [lx, ly], [lx, top]);
  expect(await order()).toEqual(["item-row", "layer-row"]);
  await expect.poll(red).toBeGreaterThan(80);
  await page.keyboard.press("ControlOrMeta+z");
  expect(await order()).toEqual(["layer-row", "item-row"]);
});

test("文字をクリップと同じ行の空きに置き、保存する", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("s");
  await expect(page.locator(".clip")).toHaveCount(2);
  await page.getByRole("button", { name: "＋ タップ印" }).click();
  await expect(page.locator(".item-bar")).toHaveCount(1);
  // 前半のクリップを消して、空いた 0〜1 秒へ、1 秒からの印を移す。
  await page.locator(".clip").first().click();
  await page.keyboard.press("Delete");
  await expect(page.locator(".clip")).toHaveCount(1);
  const [x, y, w] = await middle(page, ".item-bar"),
    [, row] = await middle(page, ".layer-row");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - w - 20, row, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator("[data-row]")).toHaveCount(1);
  await expect(page.locator(".layer-row .item-bar")).toHaveCount(1);
  const id = new URL(page.url()).searchParams.get("project")!;
  await expect
    .poll(() =>
      page.evaluate(async (id) => {
        const db = await (
            await fetch(`projects/${encodeURIComponent(id)}/data/project.json`)
          ).json(),
          p = db.lines[0].project;
        return [p.tracks.length, p.clips[0].row === p.visual.items[0].row];
      }, id),
    )
    .toEqual([1, true]);
  await page.reload();
  await expect(page.locator(".layer-row .item-bar")).toHaveCount(1);
});
