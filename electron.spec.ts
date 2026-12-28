import { _electron, expect, test } from "@playwright/test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ports } from "./testPorts";

test("Electron で一覧を開き、更新の知らせを出す", async ({ request }) => {
  const root = await mkdtemp(join(tmpdir(), "cutlet-electron-"));
  const app = await _electron.launch({
    args: ["."],
    env: {
      ...(process.env as Record<string, string>),
      // 使用中のアプリから操作を奪わないように、画面を出さない。
      CUTLET_HIDDEN: "1",
      CUTLET_PREBUILT: "1",
      CUTLET_PORT: String(ports.electron),
      CUTLET_PROJECTS: join(root, "projects"),
      CUTLET_USER_DATA: join(root, "data"),
    },
  });
  try {
    const page = await app.firstWindow();
    await expect(page.locator("h1")).toHaveText("プロジェクト");
    // アプリの起動中は、ブラウザからも同じ画面を開ける。
    const { port } = new URL(page.url());
    const response = await request.get(
      `http://localhost:${port}/__studio/projects.html`,
    );
    expect(response.status()).toBe(200);

    const restart = page.getByRole("button", { name: "再起動して更新" });
    await expect(restart).toHaveCount(0);
    const ready = () =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.send("update-state", {
          status: "ready",
          version: "9.9.9",
        }),
      );
    await ready();
    await expect(restart).toBeVisible();

    await page.getByLabel("名前", { exact: true }).fill("Electron");
    await page.getByRole("button", { name: "作成して開く" }).click();
    await expect(page.locator(".project-link")).toHaveText("Electron");
    await ready();
    await expect(restart).toBeVisible();
    // 外のページは、アプリの画面では開かない。
    await page.evaluate(() => void (location.href = "file:///etc/hosts"));
    await expect(page.locator(".project-link")).toBeVisible();
    expect(new URL(page.url()).port).toBe(port);

    // 保存先を選ぶ画面は出さず、書き出した動画がファイルになるかを調べる。
    const out = join(root, "out.mp4");
    await app.evaluate(({ session }, path) => {
      session.defaultSession.on("will-download", (_, item) =>
        item.setSavePath(path),
      );
    }, out);
    await page
      .locator(".library input[type=file]")
      .setInputFiles("fixtures/time-gray.mp4");
    await page.getByText("＋ タイムラインに追加").click();
    await page.getByText("MP4 を書き出す").click();
    await expect
      .poll(async () => (await stat(out).catch(() => null))?.size ?? 0, {
        timeout: 30000,
      })
      .toBeGreaterThan(10000);
  } finally {
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
