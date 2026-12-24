import { test, expect, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import {
  chmod,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { VERSION } from "./src/migrate";
import { ports } from "./testPorts";

// 引数なしの起動を調べるため、共有のサーバーとは別に立てる。dist は build 済みのものを使う。
const port = ports.projects,
  origin = "http://127.0.0.1:" + port,
  studio = origin + "/__studio/";
let root = "",
  trash = "",
  server: ChildProcess;
test.beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "cutlet-"));
  // 利用者のゴミ箱を使わず、別のフォルダへ移すコマンドに差し替える。
  trash = await mkdtemp(join(tmpdir(), "cutlet-trash-"));
  const command = join(trash, "trash.sh");
  await writeFile(command, '#!/bin/sh\nexec mv "$2" "$(dirname "$0")/"\n');
  await chmod(command, 0o755);
  server = spawn(process.execPath, ["server.mjs", "--port", String(port)], {
    env: {
      ...process.env,
      CUTLET_PREBUILT: "1",
      CUTLET_PROJECTS: root,
      CUTLET_TRASH: command,
    },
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
/** 最初の動画名。まだ保存されていなければ undefined。 */
const videoName = (id: string) =>
  saved(id).then(
    (data) => data.lines[0].name,
    () => undefined,
  );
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
  expect((await saved("old")).version).toBe(VERSION);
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

test("名前を変更し、素材ごと複製し、確認してからゴミ箱へ移す", async ({
  page,
}, testInfo) => {
  await create(page, "素材あり");
  await page.getByLabel("動画名").fill("元の動画");
  await expect.poll(() => videoName("素材あり")).toBe("元の動画");
  const media = "takes/0a.mp4";
  await writeFile(join(root, "素材あり", media), "movie");
  await page.getByRole("button", { name: "プロジェクト一覧" }).click();
  const card = (name: string) =>
    page
      .getByRole("listitem")
      .filter({ has: page.getByText(name, { exact: true }) });
  const status = page.getByRole("status");

  await card("素材あり").getByRole("button", { name: "名前を変更" }).click();
  const input = page.getByLabel("新しい名前");
  await expect(input).toBeFocused();
  await input.fill(" ");
  await input.press("Enter");
  await expect(page.getByRole("alert").last()).toContainText("名前を 1〜80");
  await input.press("Escape");
  await expect(input).toHaveCount(0);
  await card("素材あり").getByRole("button", { name: "名前を変更" }).click();
  await input.fill("改名後");
  await input.press("Enter");
  await expect(status).toContainText("名前を変更しました");
  await expect(card("改名後")).toHaveCount(1);
  expect((await saved("素材あり", "meta.json")).title).toBe("改名後");
  // ID は変わらないので、以前の URL で開ける。
  expect(await card("改名後").getByRole("link").getAttribute("href")).toContain(
    encodeURIComponent("素材あり"),
  );

  await card("改名後").getByRole("button", { name: "複製" }).click();
  await expect(status).toContainText("「改名後」を複製しました");
  const copy = "改名後_のコピー";
  expect((await saved(copy)).lines[0].name).toBe("元の動画");
  expect(await readFile(join(root, copy, media), "utf8")).toBe("movie");
  await page.screenshot({ path: testInfo.outputPath("actions.png") });
  // 複製を編集しても、元のプロジェクトは変わらない。
  await card("改名後 のコピー").getByRole("link").click();
  await page.getByLabel("動画名").fill("複製の動画");
  await expect.poll(() => videoName(copy)).toBe("複製の動画");
  expect((await saved("素材あり")).lines[0].name).toBe("元の動画");

  const list = await page.context().newPage();
  await list.goto(studio + "projects.html");
  const target = list.getByRole("listitem").filter({ hasText: "のコピー" });
  await target.getByRole("button", { name: "削除" }).click();
  expect(await readdir(root)).toContain(copy);
  // 確認の表示に変わっても、ボタンは 1 行に収まる。
  const tops = await target
    .getByRole("button")
    .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  await list.screenshot({ path: testInfo.outputPath("confirm.png") });
  await target.getByRole("button", { name: "本当に削除" }).click();
  await expect(list.getByRole("status")).toContainText("ゴミ箱に移しました");
  await expect(target).toHaveCount(0);
  expect(await readdir(root)).not.toContain(copy);
  expect(await readFile(join(trash, copy, media), "utf8")).toBe("movie");
  // 開いたままのタブで保存しても復活せず、同じ名前で作っても ID を使い回さない。
  await page.getByLabel("動画名").fill("削除後の編集");
  await expect(page.locator("header [role=status]")).toContainText(
    "保存失敗 404",
  );
  await create(list, "改名後 のコピー");
  await expect(list.getByLabel("動画名")).toHaveValue("動画 1");
  expect(new URL(list.url()).searchParams.get("project")).toBe(copy + "-2");
  expect(await readdir(root)).not.toContain(copy);
});

test("読み込めないプロジェクトも削除でき、範囲外のフォルダは操作しない", async ({
  page,
}) => {
  await mkdir(join(root, "broken"));
  await writeFile(join(root, "broken", "project.json"), "{");
  await mkdir(join(root, "other"));
  await page.goto(studio + "projects.html");
  const broken = page.getByRole("listitem").filter({ hasText: "broken" });
  await expect(broken.getByRole("button")).toHaveText(["削除"]);
  await broken.getByRole("button").click();
  await broken.getByRole("button").click();
  await expect(broken).toHaveCount(0);
  expect(await readdir(trash)).toContain("broken");
  const remove = (id: string) =>
    page.evaluate(
      async (id) =>
        (await fetch("projects/" + id, { method: "DELETE" })).status,
      id,
    );
  expect(await remove("other")).toBe(404);
  expect(await remove("..%2F..%2Fetc")).toBe(404);
  expect(await readdir(root)).toContain("other");
});

test("512MB を超える素材を保存でき、途中で切れたら何も残さない", async ({
  page,
}) => {
  await create(page, "大きい素材");
  await expect(page.getByText("＋ 動画・音声を読み込む")).toBeVisible();
  const block = new Uint8Array(8 * 1024 * 1024),
    takes = join(root, "大きい素材", "takes");
  const upload = (name: string, blocks: number, fails = false) => {
    let n = 0;
    return fetch(
      studio +
        "projects/" +
        encodeURIComponent("大きい素材") +
        "/data/takes/" +
        name,
      {
        method: "PUT",
        headers: { origin },
        duplex: "half",
        body: new ReadableStream({
          pull(controller) {
            if (n++ < blocks) controller.enqueue(block);
            else if (fails) controller.error(Error("切断"));
            else controller.close();
          },
        }),
      } as RequestInit,
    );
  };
  expect((await upload("0b.mp4", 65)).status).toBe(204);
  expect((await stat(join(takes, "0b.mp4"))).size).toBe(65 * block.length);
  await rm(join(takes, "0b.mp4"));
  await expect(upload("0c.mp4", 2, true)).rejects.toThrow();
  await expect.poll(() => readdir(takes)).toEqual([]);
});

test("保存と同時に読んでも、project.json が途中で切れない", async ({
  page,
}) => {
  await create(page, "同時の読み書き");
  await expect(page.getByText("＋ 動画・音声を読み込む")).toBeVisible();
  await page.goto("about:blank");
  const url =
    studio +
    "projects/" +
    encodeURIComponent("同時の読み書き") +
    "/data/project.json";
  const write = (size: number) =>
    fetch(url, {
      method: "PUT",
      headers: { origin },
      body: JSON.stringify({ version: VERSION, text: "x".repeat(size) }),
    });
  expect((await write(10)).status).toBe(204);
  let writing = true;
  const writes = (async () => {
    for (let n = 0; n < 200; n++) await write(n % 2 ? 10 : 50000);
    writing = false;
  })();
  const sizes = new Set<number>();
  while (writing)
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        const text = await (await fetch(url)).text();
        sizes.add(JSON.parse(text).text.length);
      }),
    );
  await writes;
  expect([...sizes].sort()).toEqual([10, 50000]);
});
