import { expect, test, type Page } from "@playwright/test";

async function open(page: Page) {
  await page.goto("./projects.html");
  const id = await page.evaluate(async () => {
    const response = await fetch("projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "ナレーション" }),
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

test("再生しながら録った音を、その位置に置く", async ({ page }) => {
  // マイクの代わりに、再生位置が 2 秒を過ぎたときに鳴り始める音を渡す。
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext(),
        out = ctx.createMediaStreamDestination(),
        tone = ctx.createOscillator(),
        g = ctx.createGain();
      g.gain.value = 0;
      tone.connect(g).connect(out);
      tone.start();
      const timer = setInterval(() => {
        const t = parseFloat(
          document.querySelector("footer output")!.textContent!,
        );
        if (t < 2) return;
        g.gain.value = 0.5;
        clearInterval(timer);
      }, 5);
      return out.stream;
    };
  });
  await open(page);
  await page.locator("footer output").click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowRight");
  await page.getByText("● ナレーション").click();
  await expect(page.getByText("■ 録音を終える")).toBeVisible();
  await expect
    .poll(async () =>
      parseFloat((await page.locator("footer output").textContent())!),
    )
    .toBeGreaterThan(3);
  await page.getByText("■ 録音を終える").click();
  const audio = page.locator(".clip.audio");
  await expect(audio).toHaveCount(1);
  await expect(audio).toContainText("ナレーション 1");
  // 元の動画の音を消し、書き出した音が 2 秒ごろに始まるか調べる。
  await page
    .locator(".layer-row")
    .nth(1)
    .getByRole("button", { name: "ミュート" })
    .click();
  const download = page.waitForEvent("download", { timeout: 30000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  const begins = await page.evaluate(async () => {
    const href = [...document.querySelectorAll("a")].find(
        (a) => a.download,
      )!.href,
      sound = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(
        await (await fetch(href)).arrayBuffer(),
      );
    return sound.getChannelData(0).findIndex((v) => Math.abs(v) > 0.1) / 48000;
  });
  expect(begins).toBeGreaterThan(1.85);
  expect(begins).toBeLessThan(2.25);
  // 1 回の undo で行が消え、素材は残る。
  await page.locator("footer output").click();
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(audio).toHaveCount(0);
  await expect(page.locator(".library article")).toHaveCount(2);
});

test("マイクを使えないときは、許可する場所を示す", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("", "NotAllowedError"));
  });
  await open(page);
  await page.getByText("● ナレーション").click();
  await expect(page.locator("header [role=status]")).toContainText(
    "システム設定",
  );
  await expect(page.getByText("● ナレーション")).toBeVisible();
});
