// 展開したアプリを一時フォルダで起動し、内蔵デモから MP4 までを確認する。
import { _electron, expect } from "@playwright/test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

if (!process.argv[2]) throw Error("起動する実行ファイルを指定してください");
const root = await mkdtemp(join(tmpdir(), "Video Cutlet 検証 "));
const out = join(root, "録画.mp4");
let app;
try {
  app = await _electron.launch({
    executablePath: resolve(process.argv[2]),
    env: {
      ...process.env,
      CUTLET_PORT: "49283",
      CUTLET_HIDDEN: "1",
      CUTLET_PROJECTS: join(root, "保存先"),
      CUTLET_USER_DATA: join(root, "settings"),
    },
  });
  const page = await app.firstWindow();
  await app.evaluate(({ session }, file) => {
    session.defaultSession.on("will-download", (_, item) =>
      item.setSavePath(file),
    );
  }, out);
  await page.getByLabel("名前", { exact: true }).fill("動作確認");
  await page.getByLabel("録画するゲーム").selectOption("demo");
  await page.getByRole("button", { name: "作成して開く" }).click();
  await page.getByText(/1600×2000 → /).waitFor();
  await page.locator("iframe").click();
  await page.keyboard.press("r");
  await expect(page.locator("header span")).toHaveText("録画中", {
    timeout: 30000,
  });
  await page.waitForTimeout(3000);
  await page.keyboard.press("r");
  await expect(page.locator("header span")).toContainText("保存しました", {
    timeout: 30000,
  });
  await page.reload();
  await page.getByText(/編集/).click();
  await page.getByText("＋ タイムラインに追加").click();
  await page.getByRole("button", { name: "▶ 再生", exact: true }).click();
  await page.getByRole("button", { name: "Ⅱ 停止", exact: true }).click();
  await page.getByText("MP4 を書き出す").click();
  await expect
    .poll(async () => (await stat(out).catch(() => null))?.size ?? 0, {
      timeout: 90000,
    })
    .toBeGreaterThan(10000);
  console.log("デモ録画・再読込・再生・MP4 書き出し OK");
} finally {
  await app?.close();
  await rm(root, { recursive: true, force: true, maxRetries: 5 });
}
