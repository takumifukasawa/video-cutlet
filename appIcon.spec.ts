import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("起動用アプリにアイコンが入り、署名が有効", async () => {
  test.skip(process.platform !== "darwin", "macOS の osacompile を使う");
  const root = await mkdtemp(join(tmpdir(), "cutlet-app-")),
    app = join(root, "Video Cutlet.app");
  try {
    execFileSync(process.execPath, ["make-app.mjs", app]);
    const used = await readFile(join(app, "Contents/Resources/applet.icns"));
    expect(used.equals(await readFile("icon.icns"))).toBe(true);
    // 署名が中身と合わなければ、ここで失敗する。
    execFileSync("codesign", ["--verify", "--strict", app]);
  } finally {
    await rm(root, { recursive: true });
  }
});

test("タブのアイコンが読み込める", async ({ page }) => {
  for (const path of ["", "projects.html", "design.html"]) {
    await page.goto(path);
    const href = await page
      .locator('link[rel="icon"]')
      .evaluate((link: HTMLLinkElement) => link.href);
    const icon = await page.request.get(href);
    expect(icon.status()).toBe(200);
    expect(icon.headers()["content-type"]).toContain("image/svg+xml");
  }
});
