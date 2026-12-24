import { expect, test } from "@playwright/test";
import {
  decodeText,
  parseSrt,
  rippleVisual,
  shownItems,
  wrap,
} from "./src/subtitles";

const parse = (s: string) => {
  let n = 0;
  return parseSrt(s, () => String(++n));
};

test("SRT の時刻と本文を読み、装飾を外し、誤った字幕を飛ばす", () => {
  const { cues, skipped } = parse(
    [
      "\uFEFF1",
      "00:00:01,500 --> 00:00:03,000",
      "<i>一行目</i>",
      "{\\an8}二行目 a < b",
      "",
      "2",
      "01:00:00.5 --> 01:00:01.25",
      "2024",
      "",
      "3",
      "00:00:09,000 --> 00:00:08,000",
      "逆順",
      "4",
      "00:00:10,000 --> 00:00:11,000",
      "",
      "5",
      "aa --> bb",
      "壊れた時刻",
    ].join("\r\n"),
  );
  expect(cues).toEqual([
    { id: "1", from: 1.5, to: 3, text: "一行目\n二行目 a < b" },
    { id: "2", from: 3600.5, to: 3601.25, text: "2024" },
  ]);
  expect(skipped).toBe(3);
  expect(parse("字幕ではない文章").cues).toEqual([]);
});

test("文字コードを見分ける", () => {
  expect(decodeText(new TextEncoder().encode("字幕"))).toBe("字幕");
  expect(decodeText(new Uint8Array([0x8e, 0x9a, 0x96, 0x8b]))).toBe("字幕");
  expect(decodeText(new Uint8Array([0xff, 0xfe, 0x57, 0x5b]))).toBe("字");
});

test("その時刻の本文だけを出し、削除して詰めると 1 件ずつ詰まる", () => {
  const items = [
    {
      text: "",
      cues: [
        { id: "a", from: 0, to: 1, text: "あ" },
        { id: "b", from: 2, to: 3, text: "い" },
        { id: "c", from: 4, to: 6, text: "う" },
        { id: "d", from: 5, to: 6, text: "え" },
      ],
    },
  ];
  const texts = (t: number) => shownItems(items, t).map((i) => i.text);
  expect([0.5, 1, 2.5, 5].map(texts)).toEqual([["あ"], [], ["い"], ["う\nえ"]]);
  expect(
    rippleVisual(items, 2, 5)[0].cues.map(({ id, from, to }) => [id, from, to]),
  ).toEqual([
    ["a", 0, 1],
    ["c", 2, 3],
    ["d", 2, 3],
  ]);
});

test("長い字幕を幅に収めて折り返す", () => {
  const width = (s: string) => s.length;
  const lines = wrap("今日はとても良い天気なので、散歩に行きます。", 8, width);
  expect(lines.join("")).toBe("今日はとても良い天気なので、散歩に行きます。");
  // 行末にはみ出してよいのは句読点の 1 文字だけ。
  for (const l of lines) {
    expect(l.length).toBeLessThanOrEqual(9);
    expect(l).not.toMatch(/^[、。]/);
  }
  expect(wrap("a quick brown fox", 8, width)).toEqual([
    "a quick",
    "brown",
    "fox",
  ]);
  expect(wrap("短い\n二行", 8, width)).toEqual(["短い", "二行"]);
  expect(wrap("abcdefghij", 4, width)).toEqual(["abcd", "efgh", "ij"]);
});

test("SRT を読み込み、1 行に並べ、プレビューと書き出しに出す", async ({
  page,
}) => {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "字幕" }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto("./?project=" + encodeURIComponent(id));
  await page
    .locator(".library input[type=file]")
    .setInputFiles("fixtures/time-gray.mp4");
  await page.getByText("＋ タイムラインに追加").click();
  await expect(page.locator(".clip")).toHaveCount(1);
  const srt = page.locator("input[accept='.srt']");
  await srt.setInputFiles({
    name: "空.srt",
    mimeType: "text/plain",
    buffer: Buffer.from("なし"),
  });
  const status = page.locator("header [role=status]");
  await expect(status).toContainText("字幕が見つかりません");
  await srt.setInputFiles({
    name: "字幕.srt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "1\n00:00:01,000 --> 00:00:02,000\n■■■■\n\n2\n00:00:03,000 --> 00:00:04,000\n■■■■\n\n3\n01:00:00,000 --> 01:00:01,000\n後ろ\n",
    ),
  });
  await expect(status).toContainText("3 件読み込みました");
  await expect(status).toContainText("1 件は動画の終わりより後ろ");
  await expect(page.locator(".item-row")).toHaveCount(1);
  const bars = page.locator(".item-bar.cue");
  await expect(bars).toHaveCount(3);

  // 字幕の位置に白い文字があるか。素材は灰色。
  const white = (c: HTMLCanvasElement | HTMLVideoElement) => {
    const copy = document.createElement("canvas");
    copy.width = 320;
    copy.height = 240;
    const g = copy.getContext("2d")!;
    g.drawImage(c, 0, 0, 320, 240);
    const { data } = g.getImageData(120, 200, 80, 25);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 245) n++;
    return n > 60;
  };
  const preview = page.locator(".area canvas").first();
  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  for (const shown of [false, true, false, true, false]) {
    await expect.poll(() => preview.evaluate(white)).toBe(shown);
    await page.keyboard.press("Shift+ArrowRight");
  }

  // 1 件目を 1 秒後ろへ動かし、本文を直す。
  const b = (await bars.first().boundingBox())!;
  await page.mouse.move(b.x + 30, b.y + 8);
  await page.mouse.down();
  await page.mouse.move(b.x + 60, b.y + 8);
  await page.mouse.move(b.x + 90, b.y + 8);
  await page.mouse.up();
  const from = page.getByRole("spinbutton", { name: "字幕の開始（秒）" });
  await expect
    .poll(async () => Number(await from.getAttribute("aria-valuenow")))
    .toBeCloseTo(2, 1);
  await page.getByLabel("字幕の本文").first().fill("■■■■■");
  await expect(bars.first()).toHaveText("■■■■■");

  const download = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  const seen: boolean[] = [];
  for (const t of [1.5, 2.5, 3.5, 4.5]) {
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
    seen.push(await video.evaluate(white));
  }
  expect(seen).toEqual([false, true, true, false]);

  // 選んだ 1 件だけを消し、元に戻せる。
  await bars.first().click();
  await page.keyboard.press("Delete");
  await expect(bars).toHaveCount(2);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(bars).toHaveCount(3);
});
