import { test, expect, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// 引数なしの起動を調べるため、共有のサーバーとは別に立てる。dist は build 済みのものを使う。
const port = 4310,
  origin = "http://127.0.0.1:" + port,
  studio = origin + "/__studio/";
let root = "",
  server: ChildProcess;
test.beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "cutlet-"));
  server = spawn(process.execPath, ["server.mjs", "--port", String(port)], {
    env: { ...process.env, CUTLET_PREBUILT: "1", CUTLET_PROJECTS: root },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise<void>((done, fail) => {
    server.stdout!.once("data", () => done());
    server.once("exit", () => fail(Error("サーバーが起動しませんでした")));
  });
});
test.afterAll(() => {
  server.kill();
});
const saved = async (id: string, file = "project.json") =>
  JSON.parse(await readFile(join(root, id, file), "utf8"));
async function create(page: Page, name: string, source?: string) {
  await page.goto(studio + "projects.html");
  await page.getByLabel("名前").fill(name);
  if (source) await page.getByLabel("録画するゲーム").selectOption(source);
  await page.getByRole("button", { name: "作成して開く" }).click();
}

test("ゲームなしで作成し、一覧から切り替えても保存先が混ざらない", async ({
  page,
}, testInfo) => {
  await page.goto(studio);
  await expect(page).toHaveURL(studio + "projects.html");
  await create(page, "旅行 2026/夏");
  await expect(page.getByText("＋ 動画・音声を読み込む")).toBeVisible();
  await expect(page.locator("header button").first()).toContainText("編集");
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByLabel("動画名").fill("一本目");
  await page.screenshot({ path: testInfo.outputPath("edit-only.png") });
  await page.getByRole("button", { name: "プロジェクト一覧" }).click();
  await expect(page.getByRole("link", { name: /旅行 2026\/夏/ })).toBeVisible();

  await create(page, "旅行 2026/夏");
  await expect(page.getByLabel("動画名")).toHaveValue("動画 1");
  await page.getByLabel("動画名").fill("二本目");
  await page.getByRole("button", { name: "プロジェクト一覧" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await page.screenshot({ path: testInfo.outputPath("projects.png") });
  await page.getByRole("link").last().click();
  await expect(page.getByLabel("動画名")).toHaveValue("一本目");
  expect((await saved("旅行_2026_夏")).lines[0].name).toBe("一本目");
  expect((await saved("旅行_2026_夏-2")).lines[0].name).toBe("二本目");
});

test("ゲーム付きは別のポートで開き、編集だけのプロジェクトと並べて使える", async ({
  page,
}) => {
  await create(page, "デモ録画", "demo");
  await expect(page.getByText(/1600×2000 → /)).toBeVisible();
  const url = new URL(page.url());
  expect(url.port).not.toBe(String(port));
  await create(page, "デモ録画 2", "demo");
  await expect(page.getByText(/1600×2000 → /)).toBeVisible();
  expect(new URL(page.url()).port).toBe(url.port);
});

test("入力の誤りは理由を示し、フォルダを作らない", async ({ page }) => {
  const before = await readdir(root);
  await page.goto(studio + "projects.html");
  const name = page.getByLabel("名前");
  await expect(name).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "作成して開く" }).click();
  await expect(page.getByRole("alert")).toContainText("名前を");
  await name.fill("誤り");
  await page.getByLabel("録画するゲーム").selectOption("url");
  await page.getByRole("button", { name: "作成して開く" }).click();
  await expect(page.getByRole("alert")).toContainText("URL を入力");
  await page.getByLabel("録画するゲーム").selectOption("folder");
  await page.getByLabel("パス").fill("/no/such/folder");
  await page.getByRole("button", { name: "作成して開く" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "フォルダが見つかりません",
  );
  expect(await readdir(root)).toEqual(before);
  const outside = await page.request.get(
    studio + "projects/..%2F..%2Fetc/data/project.json",
  );
  expect(outside.status()).toBe(404);
});

test("以前の形式は控えを残して保存し、古い画面と新しい形式では上書きしない", async ({
  page,
}) => {
  const old = {
    settings: { aspect: "4:5", stage: 1, params: "", gameParams: {}, fps: 60 },
    takes: [],
    index: 0,
    edit: false,
    lines: [
      {
        id: "l",
        name: "以前の動画",
        project: {
          clips: [],
          bgm: {
            asset: "",
            name: "",
            volume: 1,
            offset: 0,
            loop: true,
            fadeIn: 0,
            fadeOut: 0,
          },
          gameVolume: 1,
          scale: 0.5,
          fps: 60,
          visual: {
            game: [0, 0, 1, 1],
            bg: "#101418",
            radius: 0,
            shadow: false,
            items: [],
            hand: { show: true, size: 220, ripple: true, dx: 0, dy: 0 },
          },
        },
      },
    ],
  };
  for (const [id, data] of [
    ["old", old],
    ["future", { ...old, version: 99 }],
  ] as const) {
    await mkdir(join(root, id));
    await writeFile(join(root, id, "project.json"), JSON.stringify(data));
  }
  await page.goto(studio + "?project=old");
  await expect(page.getByLabel("動画名")).toHaveValue("以前の動画");
  await page.getByLabel("動画名").fill("変更後");
  await expect
    .poll(async () => (await saved("old")).lines[0].name)
    .toBe("変更後");
  expect((await saved("old")).version).toBe(1);
  expect(await saved("old", "project.v0.json")).toEqual(old);
  const status = await page.evaluate(
    async (body) =>
      (await fetch("projects/old/data/project.json", { method: "PUT", body }))
        .status,
    JSON.stringify(old),
  );
  expect(status).toBe(409);
  expect((await saved("old")).lines[0].name).toBe("変更後");

  await page.goto(studio + "?project=future");
  await expect(page.getByRole("alert")).toContainText("新しいバージョン");
  expect((await saved("future")).version).toBe(99);
});
