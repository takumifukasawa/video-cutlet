import { expect, test, type Page } from "@playwright/test";
import {
  fitZoom,
  MAX_ZOOM,
  minZoom,
  TAIL,
  ticks,
  tickStep,
  visibleRange,
  zoomAt,
  zoomPosition,
} from "./src/timelineScale";
import { addPeaks, RATE, shape } from "./src/wavePeaks";

test("全体表示の倍率は長さと幅から決まり、短い動画と空でも範囲に収まる", () => {
  expect(fitZoom(600, 900) * 600 + TAIL).toBeCloseTo(900);
  expect(fitZoom(0.5, 900)).toBe(MAX_ZOOM);
  expect(fitZoom(0, 900)).toBe(MAX_ZOOM);
  expect(fitZoom(600, 20)).toBeGreaterThan(0);
  expect(minZoom(600, 900)).toBe(fitZoom(600, 900));
  // 短い動画の下限は従来の 10 のまま。
  expect(minZoom(5, 900)).toBe(10);
  for (const min of [0.2, 10]) {
    expect(zoomAt(0, min)).toBeCloseTo(min);
    expect(zoomAt(1, min)).toBeCloseTo(MAX_ZOOM);
    expect(zoomPosition(zoomAt(0.4, min), min)).toBeCloseTo(0.4);
  }
  expect(zoomPosition(1, 10)).toBe(0);
});

test("目盛りは文字が重ならない間隔で、見えている範囲だけに置く", () => {
  expect([300, 60, 30, 10, 5, 1.4, 0.2].map(tickStep)).toEqual([
    1, 1, 2, 5, 10, 60, 300,
  ]);
  for (let z = 0.001; z < MAX_ZOOM; z *= 1.3)
    expect(tickStep(z) * z).toBeGreaterThanOrEqual(48);
  expect(ticks(0, 60, visibleRange(0, 900))).toEqual([0]);
  expect(ticks(600, 1.3, visibleRange(0, 900)).at(-1)).toBe(600);
  const far = ticks(3600, 300, visibleRange(500_000, 900));
  expect(far.length).toBeLessThan(10);
  expect(far[0] * 300).toBeLessThanOrEqual(500_000);
  expect(far.at(-1)! * 300).toBeGreaterThanOrEqual(500_900);
});

test("山は元の時刻に置き、割り切れない標本化周波数でもずれない", () => {
  const peaks = new Uint8Array(20 * RATE);
  for (const [rate, from] of [
    [48000, 0],
    [22050, 10],
  ]) {
    const left = new Float32Array(rate * 10),
      right = new Float32Array(rate * 10);
    left[Math.round(rate * 9.995)] = -0.5;
    right[Math.round(rate * 5.005)] = 2;
    addPeaks(peaks, [left, right], rate, from);
  }
  expect([...peaks.entries()].filter(([, v]) => v)).toEqual([
    [500, 255],
    [999, 128],
    [1500, 255],
    [1999, 128],
  ]);
});

/** 波形の path から、音のある範囲を左端からの px で求める。 */
function loud(path: string, left = 0) {
  const found: [number, number][] = [];
  for (const [, x, y, to] of path.matchAll(/L([\d.]+) ([\d.]+)H([\d.]+)/g)) {
    if (+y > 0.6) continue;
    const last = found.at(-1);
    if (last && +x + left - last[1] < 5) last[1] = +to + left;
    else found.push([+x + left, +to + left]);
  }
  return found;
}
test("波形は開始位置・速度・倍率・見えている範囲を反映する", () => {
  const peaks = new Uint8Array(10 * RATE);
  peaks.fill(255, 4 * RATE, 5 * RATE);
  const clip = { start: 3, end: 8, speed: 1 };
  const at = (c: typeof clip, zoom: number, from = 0, to = 1e6) => {
    const s = shape(peaks, c, zoom, from, to);
    return s && loud(s.path, s.left);
  };
  expect(at(clip, 100)).toEqual([[100, 200]]);
  expect(at(clip, 300)).toEqual([[300, 600]]);
  expect(at(clip, 10)).toEqual([[10, 20]]);
  expect(at({ ...clip, speed: 2 }, 100)).toEqual([[50, 100]]);
  expect(at({ ...clip, start: 4.5 }, 100)).toEqual([[0, 50]]);
  expect(at(clip, 100, 150, 400)).toEqual([[150, 200]]);
  expect(shape(peaks, clip, 100, 150, 400)).toMatchObject({
    left: 150,
    width: 250,
  });
  expect(shape(peaks, clip, 100, 600, 900)).toBeNull();
  expect(shape(peaks, clip, 100, -900, -300)).toBeNull();
});

type Clip = Record<string, unknown>;
/** 専用のプロジェクトに音声の隙間がある素材を読み込み、1 クリップを置く。 */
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
  const fit = page.getByRole("button", { name: "全体表示", exact: true });
  await expect(fit).toBeDisabled();
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/audio-gaps.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  const data = `projects/${encodeURIComponent(id)}/data/`;
  const read = () =>
    page.evaluate(
      async (url) => (await fetch(url)).json(),
      data + "project.json",
    );
  await expect
    .poll(async () => (await read()).lines[0].project.clips.length)
    .toBe(1);
  const take: string = (await read()).takes[0].id;
  return {
    id,
    fit,
    data,
    peaks: data + "takes/" + take + ".peaks",
    media: data + "takes/" + take + ".mp4",
    async place(make: (clip: Clip) => Clip[]) {
      const saved = await read(),
        p = saved.lines[0].project;
      p.clips = make(p.clips[0]);
      await page.evaluate(
        ([url, body]) => fetch(url, { method: "PUT", body }),
        [data + "project.json", JSON.stringify(saved)],
      );
      await page.reload();
      await expect(page.locator(".clip")).toHaveCount(p.clips.length);
    },
  };
}
const status = (page: Page, url: string, method = "GET") =>
  page.evaluate(
    async ([url, method]) =>
      (
        await fetch(url, {
          method,
          ...(method === "PUT" && { body: new Uint8Array([1, 2]) }),
        })
      ).status,
    [url, method],
  );

test("長いタイムラインの全体を表示し、拡大しても見える分だけを描く", async ({
  page,
}) => {
  const { fit, place } = await open(page, "全体表示");
  const scroll = page.locator("footer .scroll"),
    marks = page.locator(".ruler small");
  const overflow = () =>
    scroll.evaluate((el) => el.scrollWidth - el.clientWidth);
  await fit.click();
  expect(await overflow()).toBe(0);

  await place((clip) => [
    { ...clip, id: "a", at: 0 },
    { ...clip, id: "b", at: 560, start: 0, end: 4, speed: 0.1 },
  ]);
  expect(await overflow()).toBeGreaterThan(30000);
  await fit.click();
  expect(await overflow()).toBe(0);
  await expect(marks.last()).toHaveText("600s");
  const boxes = await marks.evaluateAll((all) =>
    all.map((el) => el.getBoundingClientRect()).map((r) => [r.left, r.right]),
  );
  boxes
    .slice(1)
    .forEach(([left], i) => expect(left).toBeGreaterThanOrEqual(boxes[i][1]));

  const zoom = page.getByRole("slider", { name: "倍率" });
  await expect(zoom).toHaveValue("0");
  await zoom.fill("1");
  await expect(zoom).toHaveAttribute("aria-valuetext", "300 px/秒");
  await scroll.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await expect(marks.last()).toHaveText("600s");
  expect(await marks.count()).toBeLessThan(12);
  const wave = page.locator('[data-id="b"] .waveform');
  await expect(wave.locator("path")).toHaveCount(1);
  expect(await wave.evaluate((el) => el.clientWidth)).toBeLessThan(2500);
});

test("波形は音の時刻に出て、トリミングと速度に追従する", async ({ page }) => {
  await open(page, "波形");
  const clip = page.locator(".clip"),
    wave = clip.locator(".waveform");
  // 音が始まる位置を、タイムラインの時刻（秒）で返す。
  const beeps = async () => {
    const [d, zero] = await wave.evaluate((el) => [
      el.querySelector("path")?.getAttribute("d") ?? "",
      el.getBoundingClientRect().left -
        el.closest(".track")!.getBoundingClientRect().left -
        184,
    ]);
    return loud(d as string, zero as number).map(([x]) => x / 60);
  };
  const near = (expected: number[]) =>
    expect(async () => {
      const actual = await beeps();
      expect(actual).toHaveLength(expected.length);
      actual.forEach((t, i) =>
        expect(Math.abs(t - expected[i])).toBeLessThan(0.03),
      );
    }).toPass({ timeout: 15000 });
  await near([0.25, 1.75, 3.25]);

  // 左端を 1 秒分削っても、残りの音は動かない。
  const box = (await clip.boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 64, box.y + 10, { steps: 6 });
  await page.mouse.up();
  await near([1.75, 3.25]);

  const speed = page.getByRole("spinbutton", { name: "再生速度" });
  await speed.press("Enter");
  const edit = page.getByRole("textbox", { name: "再生速度" });
  await edit.fill("0.5");
  await edit.press("Enter");
  await near([2.5, 5.5]);
});

test("波形は保存して使い回し、素材と一緒に複製・削除する", async ({ page }) => {
  const { id, peaks, media } = await open(page, "波形の保存");
  const path = page.locator(".waveform path");
  await expect(path).toHaveCount(1);
  await expect.poll(() => status(page, peaks)).toBe(200);
  const drawn = await path.getAttribute("d");

  // 開き直したときは、保存した波形だけを読む。
  const fetched: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "fetch") fetched.push(r.url());
  });
  await page.reload();
  await expect(path).toHaveAttribute("d", drawn!);
  expect(fetched.some((url) => url.endsWith(".peaks"))).toBe(true);
  expect(fetched.filter((url) => url.endsWith(".mp4"))).toEqual([]);

  // 壊れた波形は計算し直す。
  expect(await status(page, peaks, "PUT")).toBe(204);
  await page.reload();
  await expect(path).toHaveAttribute("d", drawn!);
  await expect
    .poll(() =>
      page.evaluate(
        async (url) => (await (await fetch(url)).arrayBuffer()).byteLength,
        peaks,
      ),
    )
    .toBeGreaterThan(400);

  const copy = await page.evaluate(
    async (id) =>
      (
        await (
          await fetch(`projects/${encodeURIComponent(id)}/copy`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "波形の複製" }),
          })
        ).json()
      ).id as string,
    id,
  );
  const copied = peaks.replace(
    encodeURIComponent(id),
    encodeURIComponent(copy),
  );
  expect(await status(page, copied)).toBe(200);

  expect(await status(page, media, "DELETE")).toBe(204);
  expect(await status(page, peaks)).toBe(204);
  expect(await status(page, copied)).toBe(200);
  // 素材が無ければ保存しない。
  expect(await status(page, peaks, "PUT")).toBe(404);
});

test("再生中は波形を計算せず、止めてから計算する", async ({ page }) => {
  const { peaks } = await open(page, "波形と再生");
  const path = page.locator(".waveform path");
  await expect.poll(() => status(page, peaks)).toBe(200);
  // 保存した波形が無い状態の応答を、再生を始めるまで止めておく。
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route("**/*.peaks", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await held;
    await route.fulfill({ status: 204 });
  });
  const fetched: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "fetch" && r.url().endsWith(".mp4"))
      fetched.push(r.url());
  });
  await page.reload();
  await page.getByRole("button", { name: "▶ 再生", exact: true }).click();
  const answered = page.waitForResponse("**/*.peaks");
  release();
  await answered;
  await page.waitForTimeout(700);
  expect(fetched).toEqual([]);
  await expect(path).toHaveCount(0);
  await page.getByRole("button", { name: "Ⅱ 停止", exact: true }).click();
  await expect(path).toHaveCount(1);
  expect(fetched.length).toBeGreaterThan(0);
});
