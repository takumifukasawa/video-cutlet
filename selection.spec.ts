import { expect, test } from "@playwright/test";
import { groupMove, mergeSpans } from "./src/groupMove";

test("選んだものを同じだけ動かし、0 秒で止める", () => {
  const clips = [
      { id: "a", at: 2 },
      { id: "錠", at: 3, locked: true },
      { id: "外", at: 5 },
    ],
    items: Parameters<typeof groupMove>[1] = [
      { id: "文字", from: 1, to: 3 },
      { id: "全体" },
      { id: "最後まで", from: 4 },
      { id: "字幕", cues: [{ from: 1.5, to: 2 }] },
    ],
    move = groupMove(clips, items, [
      "a",
      "錠",
      "文字",
      "全体",
      "最後まで",
      "字幕",
    ]);
  move(2);
  expect(clips.map((c) => c.at)).toEqual([4, 3, 5]);
  expect(items).toEqual([
    { id: "文字", from: 3, to: 5 },
    { id: "全体" },
    { id: "最後まで", from: 6, to: undefined },
    { id: "字幕", cues: [{ from: 3.5, to: 4 }] },
  ]);
  // 一番早い文字が 0 秒に着いたら、全部が止まる。間隔は変わらない。
  move(-9);
  expect(clips.map((c) => c.at)).toEqual([1, 3, 5]);
  expect(items[0]).toMatchObject({ from: undefined, to: 2 });
  expect(items[3].cues).toEqual([{ from: 0.5, to: 1 }]);
});

test("重なる区間をまとめ、後ろから並べる", () => {
  expect(
    mergeSpans([
      [4, 5],
      [0, 1],
      [1, 2],
      [4.5, 6],
    ]),
  ).toEqual([
    [4, 6],
    [0, 2],
  ]);
});

test("⌘ クリックで選び、まとめて動かし、複製し、削除する", async ({ page }) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "複数選択" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await page.getByText("＋ タイムラインに追加").click();
  const clips = page.locator(".clip"),
    bar = page.locator(".item-bar"),
    x = async (l: typeof bar) => (await l.boundingBox())!.x;
  await expect(clips).toHaveCount(2);
  // 文字を 1 秒から出す。
  await page.getByText("＋ 文字").click();
  const start = page.getByRole("spinbutton", { name: "表示の開始（秒）" });
  await start.focus();
  await start.press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("1");
  await page.keyboard.press("Enter");
  await expect(start).toHaveAttribute("aria-valuenow", "1");

  await bar.click();
  await clips.first().click({ modifiers: ["ControlOrMeta"] });
  await expect(page.locator(".chosen-count")).toHaveText("2 件を選択中");
  const before = [await x(bar), await x(clips.first()), await x(clips.nth(1))];
  const box = (await clips.first().boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 10);
  await page.mouse.move(box.x + 120, box.y + 10);
  await page.mouse.up();
  await expect.poll(() => x(bar)).toBeCloseTo(before[0] + 60, 0);
  expect(await x(clips.first())).toBeCloseTo(before[1] + 60, 0);
  expect(await x(clips.nth(1))).toBeCloseTo(before[2], 0);
  // 1 回の undo で両方が戻る。
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => x(bar)).toBeCloseTo(before[0], 0);
  expect(await x(clips.first())).toBeCloseTo(before[1], 0);

  await expect(page.locator(".chosen-count")).toHaveText("2 件を選択中");
  await page.keyboard.press("ControlOrMeta+d");
  await expect(clips).toHaveCount(3);
  await expect(bar).toHaveCount(2);
  await page.keyboard.press("Delete");
  await expect(clips).toHaveCount(2);
  await expect(bar).toHaveCount(1);
  await expect(page.locator(".chosen-count")).toHaveCount(0);

  // 押しただけなら、押したものだけの選択に戻る。
  await clips.first().click();
  await clips.nth(1).click({ modifiers: ["ControlOrMeta"] });
  await expect(page.locator(".chosen-count")).toHaveCount(1);
  await clips.first().click();
  await expect(page.locator(".chosen-count")).toHaveCount(0);
  await expect(page.locator(".layer-row.selected")).toHaveCount(1);
  // 2 つとも選んで詰めると、両方の区間が無くなる。
  await clips.nth(1).click({ modifiers: ["ControlOrMeta"] });
  await page.keyboard.press("Shift+Delete");
  await expect(clips).toHaveCount(0);
});
