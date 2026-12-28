import { expect, test, type Page } from "@playwright/test";

test("localhost でも開け、別の画面の変更を上書きしない", async ({
  page,
  context,
  baseURL,
}) => {
  const local = baseURL!.replace("127.0.0.1", "localhost");
  await page.goto(local + "projects.html");
  await page.getByLabel("名前", { exact: true }).fill("同時編集");
  await page.getByRole("button", { name: "作成して開く" }).click();
  await page.waitForURL(/\?project=/);
  const id = new URL(page.url()).searchParams.get("project")!;
  /** 保存済みの文字の数。最初の保存の前は 0。 */
  const saved = () =>
    page.evaluate(async (id) => {
      const response = await fetch(
        `projects/${encodeURIComponent(id)}/data/project.json`,
      );
      if (!response.ok) return 0;
      return (await response.json()).lines[0].project.visual.items.length;
    }, id);
  const addText = (target: Page) =>
    target.getByRole("button", { name: "＋ 文字", exact: true }).click();
  await addText(page);
  await expect.poll(saved).toBe(1);

  const other = await context.newPage();
  await other.goto(baseURL + "?project=" + encodeURIComponent(id));
  await addText(other);
  await expect.poll(saved).toBe(2);
  // 続けて保存しても、自分の保存とはぶつからない。
  await addText(other);
  await expect.poll(saved).toBe(3);

  await addText(page);
  await expect(page.locator("header [role=status]")).toContainText(
    "別のウィンドウかタブで変更されたため",
  );
  expect(await saved()).toBe(3);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await addText(page);
  await expect.poll(saved).toBe(4);
});

test("知らない名前での接続は断る", async ({ request, baseURL }) => {
  const get = (host: string) =>
    request.get(baseURL + "config", { headers: { Host: host } });
  const port = new URL(baseURL!).port;
  expect((await get("localhost:" + port)).status()).toBe(200);
  expect((await get("example.test:" + port)).status()).toBe(403);
  const put = await request.put(baseURL + "preferences", {
    headers: {
      Host: "localhost:" + port,
      Origin: "http://127.0.0.1:" + port,
    },
    data: {},
  });
  expect(put.status()).toBe(403);
});
