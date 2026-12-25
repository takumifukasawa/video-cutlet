import { expect, test } from "@playwright/test";
import { inView, viewAt, visibleZooms } from "./src/clipZoom";

const zoom = (more = {}) => ({
  id: "z",
  from: 2,
  to: 6,
  x: 0.5,
  y: 0.5,
  scale: 4,
  ...more,
});

test("区間の両端で滑らかに寄り、映像の外を見せない", () => {
  const c = { speed: 1, zooms: [zoom({ x: 1, y: 0.3 })] };
  expect(viewAt(c, 1.99)).toBeUndefined();
  expect(viewAt(c, 6)).toBeUndefined();
  expect(viewAt(c, 2)).toMatchObject({ k: 1, x: 0.5, y: 0.5 });
  expect(viewAt(c, 2.2)!.k).toBeCloseTo(2);
  expect(viewAt(c, 4)).toMatchObject({ k: 4, x: 0.875, y: 0.3 });
  expect(viewAt(c, 5.8)!.k).toBeCloseTo(2);
  for (let t = 2; t < 6; t += 0.05) {
    const v = viewAt(c, t)!,
      [left, top] = inView(v, 0, 0),
      [right, bottom] = inView(v, 1, 1);
    expect(Math.max(left, top)).toBeLessThan(1e-9);
    expect(Math.min(right, bottom)).toBeGreaterThan(1 - 1e-9);
  }
  // 2 倍速でも、画面上では同じ時間をかけて寄る。
  expect(viewAt({ ...c, speed: 2 }, 2.4)!.k).toBeCloseTo(2);
  // 短い区間では、半分で寄り、半分で戻る。
  expect(viewAt({ speed: 1, zooms: [zoom({ to: 2.2 })] }, 2.1)!.k).toBeCloseTo(
    4,
  );
});

test("クリップで使う部分にかかる寄りだけを並べる", () => {
  const zooms = [zoom({ id: "b", from: 5, to: 7 }), zoom({ id: "a" })];
  const ids = (start: number, end: number) =>
    visibleZooms({ zooms, start, end }).map((z) => z.id);
  expect(ids(0, 10)).toEqual(["a", "b"]);
  expect(ids(6, 10)).toEqual(["b"]);
  expect(ids(0, 2)).toEqual([]);
});

// fixtures/audio-gaps.mp4 の下側は、左から赤・緑・黄・青・紫・水色の帯。
test("画面で付けた寄りが、プレビューと書き出しで一致する", async ({ page }) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "寄り" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/audio-gaps.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  await page.locator(".layer-row .layer-name").click();
  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowRight");
  /** 左から 10% の位置の色。赤・緑・青のどれが強いか。 */
  const color = (el: HTMLCanvasElement | HTMLVideoElement) => {
    const g = document.createElement("canvas").getContext("2d")!;
    g.drawImage(el, 0, 0, 100, 100);
    return [...g.getImageData(10, 92, 1, 1).data]
      .slice(0, 3)
      .map((n) => (n > 128 ? 1 : 0))
      .join("");
  };
  const preview = page.locator(".area canvas").first();
  await expect.poll(() => preview.evaluate(color)).toBe("100");
  // 中央へ 2 倍に寄ると、左端の赤が外れて緑が見える。
  await page.getByText("＋ 再生位置から寄る").click();
  await expect(page.locator(".clip .zoom")).toHaveCount(1);
  await expect.poll(() => preview.evaluate(color)).toBe("010");
  // 中心を右端にすると、青が見える。
  const x = page.getByRole("spinbutton", { name: "中心の横" });
  await x.focus();
  await x.press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("100");
  await page.keyboard.press("Enter");
  await expect.poll(() => preview.evaluate(color)).toBe("001");

  const download = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  const seen: string[] = [];
  for (const t of [0.5, 2, 3.5]) {
    const video = await page.evaluateHandle(async (t) => {
      const v = document.createElement("video");
      v.src = [...document.querySelectorAll("a")].find((a) => a.download)!.href;
      await new Promise((done) => (v.onloadeddata = done));
      await new Promise((done) => {
        v.onseeked = done;
        v.currentTime = t;
      });
      return v;
    }, t);
    seen.push(await video.evaluate(color));
  }
  expect(seen).toEqual(["100", "001", "100"]);

  // 寄りの途中で分割しても、両方で続く。片方を直しても、もう片方は変わらない。
  await page.locator("footer output").click();
  await page.getByText("分割 S").click();
  await expect(page.locator(".clip")).toHaveCount(2);
  await expect(page.locator(".clip .zoom")).toHaveCount(2);
  await page.getByRole("button", { name: /×2\.0$/ }).click();
  await page.getByText("寄りを削除").click();
  await expect(page.locator(".clip .zoom")).toHaveCount(1);
});
