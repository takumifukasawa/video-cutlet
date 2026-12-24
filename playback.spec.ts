import { expect, test } from "@playwright/test";
import { upcoming } from "./src/upcoming";
import type { Clip } from "./src/model";

type Project = { lines: { project: { clips: Record<string, unknown>[] } }[] };

// 明るさが 1 コマごとに 1 ずつ上がる 6 秒の素材。明るさから、映っているコマが分かる。
test("開いた直後から映り、切れ目でも映像が消えない", async ({ page }) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "切れ目" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  const data = `projects/${encodeURIComponent(id)}/data/project.json`;
  const read = () =>
    page.evaluate(
      async (url) => (await fetch(url)).json() as Promise<Project>,
      data,
    );
  await expect
    .poll(async () => (await read()).lines[0].project.clips.length)
    .toBe(1);

  // 1 秒の切れ目は素材が続き、2 秒の切れ目では素材の 2 秒から 4 秒へ飛ぶ。
  const saved = await read(),
    [clip] = saved.lines[0].project.clips;
  saved.lines[0].project.clips = [
    { ...clip, id: "a", at: 0, start: 0, end: 1 },
    { ...clip, id: "b", at: 1, start: 1, end: 2 },
    { ...clip, id: "c", at: 2, start: 4, end: 5 },
  ];
  await page.evaluate(
    ([url, body]) => fetch(url, { method: "PUT", body }),
    [data, JSON.stringify(saved)],
  );
  await page.reload();
  await expect(page.locator(".clip")).toHaveCount(3);

  const level = () =>
    page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>(".area canvas")!;
      return c.getContext("2d")!.getImageData(c.width / 2, c.height / 2, 1, 1)
        .data[0];
    });
  await expect.poll(level).toBeGreaterThan(40);

  const samples = await page.evaluate(
    () =>
      new Promise<{ t: number; level: number }[]>((done) => {
        const c = document.querySelector<HTMLCanvasElement>(".area canvas")!,
          g = c.getContext("2d")!,
          found: { t: number; level: number }[] = [],
          start = performance.now();
        document.querySelector<HTMLElement>(".play-toggle")!.click();
        (function tick() {
          const t = (performance.now() - start) / 1000;
          found.push({
            t,
            level: g.getImageData(c.width / 2, c.height / 2, 1, 1).data[0],
          });
          if (t < 2.8) requestAnimationFrame(tick);
          else done(found);
        })();
      }),
  );
  await page.locator(".play-toggle").click();
  expect(samples.filter((s) => s.level < 40)).toEqual([]);
  // 削った 2〜4 秒のコマ（明るさ 121〜190）が一瞬でも出ない。
  expect(samples.filter((s) => s.level > 123 && s.level < 188)).toEqual([]);
  // 絵は戻らず、止まらずに進む。再生の開始を待つ分だけ余裕を持たせる。
  samples.slice(1).forEach((s, i) => {
    expect(s.level).toBeGreaterThanOrEqual(samples[i].level);
  });
  expect(samples.at(-1)!.level).toBeGreaterThan(204);
});

test("素材が続く切れ目では、次の動画を別に用意しない", () => {
  const clip = (id: string, at: number, start: number, end: number) =>
    ({ id, take: "t", at, start, end, speed: 1 }) as Clip;
  const a = clip("a", 0, 0, 1),
    active = [{ c: a, time: 0.5 }];
  const ids = (next: Clip, t = 0.5) =>
    upcoming([a, next], active, t).map(({ c }) => c.id);
  expect(ids(clip("b", 1, 1, 2))).toEqual([]);
  expect(ids(clip("b", 1, 1.5, 2))).toEqual(["b"]);
  expect(ids({ ...clip("b", 1, 1, 2), take: "u" })).toEqual(["b"]);
  expect(ids({ ...clip("b", 1, 1, 2), speed: 2 })).toEqual(["b"]);
  expect(ids(clip("b", 3, 1.5, 2))).toEqual([]);
});
