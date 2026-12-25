import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { exportBitrate } from "./src/encode";
import { outputFps, peakRate } from "./src/frameRate";

/** 他のテストと同時に走るため、専用のプロジェクトを使う。 */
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
}
const load = (page: Page, ...names: string[]) =>
  page
    .locator(".library input[type=file]")
    .setInputFiles(names.map((name) => "fixtures/" + name));
const takes = (page: Page) => page.locator(".library article");
const fps = (page: Page) => page.getByRole("combobox", { name: "fps" });

test("可変 fps の素材は、速く動く部分から fps を決める", () => {
  const steady = (rate: number, seconds: number, from = 0) =>
    Array.from({ length: rate * seconds }, (_, i) => from + i / rate);
  expect(peakRate(steady(30, 2))).toBe(30);
  // B フレームのある素材では、時刻が前後して並ぶ。
  expect(peakRate(steady(60, 2).reverse())).toBe(60);
  // ほとんど止まっている画面収録。平均は約 15 fps。
  const recording = [
    ...steady(10, 5),
    ...steady(60, 1, 5),
    ...steady(10, 5, 6),
  ];
  expect(peakRate(recording)).toBeCloseTo(60, 1);
  // 30 fps の時刻の揺れでは 60 にしない。
  const jitter = steady(30, 4).map((t, i) => t + (i % 3) * 0.008);
  expect(outputFps(peakRate(jitter)!)).toBe(30);
  expect(peakRate([0])).toBeUndefined();
  expect(peakRate([])).toBeUndefined();
  expect(peakRate([0, 0])).toBeUndefined();
  expect([24, 25, 30, 50, 59.94, 120].map(outputFps)).toEqual([
    30, 30, 30, 60, 60, 60,
  ]);
});

test("書き出しのビットレートは 40Mbps を超えない", () => {
  expect(exportBitrate(800, 1000, 60)).toBe(5_760_000);
  expect(exportBitrate(1600, 2000, 60)).toBe(23_040_000);
  expect(exportBitrate(3840, 2160, 30)).toBe(29_859_840);
  expect(exportBitrate(3840, 2160, 60)).toBe(40_000_000);
});

test("使えない素材は、理由と対処を示して読み込まない", async ({ page }) => {
  await open(page, "使えない素材");
  // 4 本目だけが使える。前のファイルの失敗で止まらず、理由は全部残る。
  await page.locator(".library input[type=file]").setInputFiles([
    ...["mpeg4-video.mp4", "alac.m4a", "mpeg-ts.m2t"].map((name) => ({
      name,
      mimeType: "video/mp4",
      buffer: readFileSync("fixtures/" + name),
    })),
    {
      name: "time-gray.mp4",
      mimeType: "video/mp4",
      buffer: readFileSync("fixtures/time-gray.mp4"),
    },
    { name: "broken.mp4", mimeType: "video/mp4", buffer: Buffer.from("x") },
  ]);
  const failures = page.locator(".import-failures p");
  await expect(failures).toHaveCount(4, { timeout: 30000 });
  await expect(failures.nth(0)).toContainText(
    /mpeg4-video\.mp4.*扱えない映像の形式（mp4v）.*H\.264/,
  );
  await expect(failures.nth(1)).toContainText(
    /alac\.m4a.*扱えない音声の形式.*WAV か MP3/,
  );
  // WebCodecs では開けるが、video 要素では再生できない。
  await expect(failures.nth(2)).toContainText(
    /mpeg-ts\.m2t.*プレビューに使えません.*H\.264/,
  );
  await expect(failures.nth(3)).toContainText(/broken\.mp4.*壊れている/);
  await expect(takes(page)).toHaveCount(1);
  await page.getByRole("button", { name: "閉じる" }).click();
  await expect(failures).toHaveCount(0);
});

test("再生の準備が終わらない素材は、待ち続けずに知らせる", async ({ page }) => {
  await page.addInitScript(() => {
    // 読み込みが終わらない video 要素を再現し、20 秒の待ち時間を縮める。
    const src = Object.getOwnPropertyDescriptor(
      HTMLMediaElement.prototype,
      "src",
    )!;
    Object.defineProperty(HTMLMediaElement.prototype, "src", {
      ...src,
      set(value: string) {
        if (!value.startsWith("blob:")) src.set!.call(this, value);
      },
    });
    const wait = window.setTimeout.bind(window);
    window.setTimeout = ((fn: () => void, ms?: number) =>
      wait(fn, ms === 20000 ? 200 : ms)) as typeof window.setTimeout;
  });
  await open(page, "時間切れ");
  await load(page, "time-gray.mp4");
  await expect(page.locator(".import-failures p")).toContainText(
    "時間内に終わりませんでした",
  );
  await expect(takes(page)).toHaveCount(0);
});

test("音声だけ使えない動画は、無音で読み込んで知らせ、書き出せる", async ({
  page,
}) => {
  await open(page, "音声だけ使えない");
  await load(page, "audio-alac.mov");
  const note = page.locator(".lost-audio");
  await expect(note).toContainText("無音になります");
  await expect(page.locator(".import-failures")).toHaveCount(0);
  // 開き直しても表示は残る。保存が終わる前に読み込み直すと、素材が消える。
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const id = new URL(location.href).searchParams.get("project")!,
          response = await fetch(
            `projects/${encodeURIComponent(id)}/data/project.json`,
          );
        return response.ok ? (await response.json()).takes.length : 0;
      }),
    )
    .toBe(1);
  await page.reload();
  await expect(note).toBeVisible();
  await page.getByText("＋ タイムラインに追加").click();
  const download = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
});

test("最初の映像の fps に合わせ、後の映像では変えない", async ({ page }) => {
  await open(page, "fps の初期値");
  await load(page, "vfr-60.mp4", "time-gray.mp4");
  await expect(takes(page)).toHaveCount(2);
  await expect(fps(page)).toHaveValue("60");
  const add = (name: string) =>
    takes(page)
      .filter({ has: page.locator(`input[value="${name}"]`) })
      .getByText("＋ タイムラインに追加")
      .click();
  await add("time-gray.mp4");
  await expect(fps(page)).toHaveValue("30");
  // 追加と fps の変更は、まとめて戻せる。
  await page.locator("footer output").click();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".clip")).toHaveCount(0);
  await expect(fps(page)).toHaveValue("60");
  await add("time-gray.mp4");
  await add("vfr-60.mp4");
  await expect(page.locator(".clip")).toHaveCount(2);
  await expect(fps(page)).toHaveValue("30");
  // 新しいタイムラインでは、そこで最初に置いた映像に合わせる。
  await page.getByRole("button", { name: "新規" }).click();
  await expect(page.locator(".clip")).toHaveCount(0);
  await add("vfr-60.mp4");
  await expect(fps(page)).toHaveValue("60");
  // 利用者が選んだ値は、映像を足しても変わらない。
  await fps(page).selectOption("30");
  await add("vfr-60.mp4");
  await expect(fps(page)).toHaveValue("30");
});

test("fps の記録が無いテイクでは、設定の fps を変えない", async ({ page }) => {
  await open(page, "fps の無いテイク");
  await load(page, "time-gray.mp4");
  await expect(takes(page)).toHaveCount(1);
  await expect(page.locator("header [role=status]")).toHaveText("");
  // 以前のバージョンで保存した状態にする。
  await page.evaluate(async () => {
    const id = new URL(location.href).searchParams.get("project")!,
      url = `projects/${encodeURIComponent(id)}/data/project.json`,
      data = await (await fetch(url)).json();
    delete data.takes[0].fps;
    await fetch(url, { method: "PUT", body: JSON.stringify(data) });
  });
  await page.reload();
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  await expect(fps(page)).toHaveValue("60");
});
