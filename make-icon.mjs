// public/icon.svg から Mac 用の icon.icns を作る。SVG を変えたときだけ実行する。
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const work = mkdtempSync(join(tmpdir(), "cutlet-icon-")),
  set = join(work, "icon.iconset"),
  svg =
    "data:image/svg+xml;base64," +
    readFileSync("public/icon.svg").toString("base64");
mkdirSync(set);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  for (const size of [16, 32, 128, 256, 512])
    for (const scale of [1, 2]) {
      const px = size * scale;
      await page.setViewportSize({ width: px, height: px });
      // Mac のアイコンは 1024px のうち中央の 824px に絵を置く。
      await page.setContent(
        `<body style="margin:0"><img src="${svg}" style="position:absolute;left:${(px * 100) / 1024}px;top:${(px * 100) / 1024}px;width:${(px * 824) / 1024}px">`,
      );
      await page.locator("img").evaluate((img) => img.decode());
      await page.screenshot({
        path: join(set, `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`),
        omitBackground: true,
      });
    }
  execFileSync("iconutil", ["-c", "icns", set, "-o", "icon.icns"]);
} finally {
  await browser.close();
  rmSync(work, { recursive: true });
}
