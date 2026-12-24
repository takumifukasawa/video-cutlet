import { test, expect } from "@playwright/test";
test("デモの録画・再読込・編集・書き出し", async ({ page }, testInfo) => {
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  page.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) console.log(r.status(), r.url());
  });
  await page.goto("./");
  await expect(page.getByText("1600×2000 → 1600×2000")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("studio.png") });
  await page.locator("iframe").click();
  await page.keyboard.press("r");
  await expect(page.locator("header span")).toHaveText("録画中");
  await page.waitForTimeout(10000);
  await page.keyboard.press("r");
  await expect(page.locator("header span")).toContainText("保存しました", {
    timeout: 15000,
  });
  console.log(await page.locator("header span").textContent());
  await page.reload();
  await page.getByText(/編集/).click();
  await page.getByText("＋ タイムラインに追加").click();
  const frame = page.locator(".video-frame");
  const bounds = (await frame.boundingBox())!;
  const centerY = bounds.y + bounds.height / 2;
  async function drag(selector: string, dx: number, dy: number) {
    const box = (await page.locator(selector).first().boundingBox())!;
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
  }
  await drag(".video-frame", -35, 25);
  expect((await frame.boundingBox())!.x).toBeCloseTo(bounds.x - 35, 0);
  const transform = page.locator(".video-transform");
  await page.mouse.move(0, 0);
  await expect(transform).toHaveCSS("opacity", "1");
  await page.locator("footer output").click();
  await expect(transform).toHaveCSS("opacity", "0");
  await page.keyboard.press("Control+z");
  await expect(frame).toHaveCSS("left", "0px");
  await page.mouse.move(bounds.x + 20, centerY);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 55, centerY);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(frame).toHaveCSS("left", "0px");
  await page.keyboard.press("Control+Shift+z");
  expect((await frame.boundingBox())!.x).toBeCloseTo(bounds.x - 35, 0);
  await page.keyboard.press("Control+z");
  await drag(".video-transform .scale", -35, -40);
  expect((await frame.boundingBox())!.width).toBeGreaterThan(bounds.width);
  await page.keyboard.press("Control+z");
  await drag(".video-transform .scale", 50, 60);
  expect((await frame.boundingBox())!.width).toBeLessThan(bounds.width);
  const corner = (await page
    .locator(".video-transform .scale")
    .first()
    .boundingBox())!;
  const center = (await frame.boundingBox())!;
  const ox = center.x + center.width / 2,
    oy = center.y + center.height / 2;
  // 左上の角の外側を押し、中心の周りに時計回りへ 90° 回す。
  const sx = corner.x + corner.width / 2 - 10,
    sy = corner.y + corner.height / 2 - 10;
  expect(
    await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.className,
      [sx, sy],
    ),
  ).toBe("rotate");
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(ox - (sy - oy), oy + (sx - ox), { steps: 8 });
  await page.mouse.up();
  await expect(
    page.getByRole("spinbutton", { name: "回転 (°)" }),
  ).toHaveAttribute("aria-valuenow", "90");
  await page.screenshot({ path: testInfo.outputPath("transform.png") });
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  expect((await frame.boundingBox())!.width).toBeCloseTo(bounds.width, 0);
  await page.locator(".clip").click();
  await page.keyboard.press("s");
  await expect(page.locator(".clip")).toHaveCount(2);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".clip")).toHaveCount(1);
  await page
    .locator(".clip")
    .click({ position: { x: 120, y: 20 }, timeout: 3000 });
  const speed = page.getByRole("spinbutton", { name: "再生速度" });
  await speed.press("Enter");
  const edit = page.getByRole("textbox", { name: "再生速度" });
  await edit.fill("1.15");
  await edit.press("Enter");
  await expect(speed).toHaveAttribute("aria-valuenow", "1.15");
  await speed.press("Control+z");
  await expect(speed).toHaveAttribute("aria-valuenow", "1");
  await speed.press("Control+Shift+z");
  await expect(speed).toHaveAttribute("aria-valuenow", "1.15");
  await page.getByText("＋ 文字").click();
  const takeName = page.getByLabel("テイク名");
  const oldName = await takeName.inputValue();
  await takeName.fill("収録 A");
  const overlay = page.locator("textarea");
  await overlay.fill("今すぐプレイ");
  await page.keyboard.press("Control+z");
  await expect(overlay).toHaveValue("テキスト");
  await page.keyboard.press("Meta+z");
  await expect(takeName).toHaveValue(oldName);
  await page.keyboard.press("Control+Shift+z");
  await expect(takeName).toHaveValue("収録 A");
  await page.keyboard.press("Control+y");
  await expect(overlay).toHaveValue("今すぐプレイ");
  const playback = page.locator("footer > div").first();
  const layout = () =>
    playback.locator("button, output, input").evaluateAll((elements) =>
      elements.map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return { x, y, width, height };
      }),
    );
  const beforePlay = await layout();
  await page.getByRole("button", { name: "▶ 再生", exact: true }).click();
  await page.waitForTimeout(500);
  expect(await layout()).toEqual(beforePlay);
  await page.getByRole("button", { name: "Ⅱ 停止", exact: true }).click();
  expect(await layout()).toEqual(beforePlay);
  await page.screenshot({ path: testInfo.outputPath("edit.png") });
  const download = page.waitForEvent("download", { timeout: 45000 });
  await page.getByText("MP4 を書き出す").click();
  await (await download).saveAs(testInfo.outputPath("out.mp4"));
  const result = await page.evaluate(async () => {
    const data = await (await fetch("projects/test/data/project.json")).json();
    const v = document.createElement("video");
    v.src = document.querySelector("a")!.href;
    await new Promise<void>((resolve, reject) => {
      v.onloadedmetadata = () => resolve();
      v.onerror = reject;
    });
    return {
      width: v.videoWidth,
      height: v.videoHeight,
      duration: v.duration,
      source: data.takes[0].duration,
    };
  });
  expect(result.width).toBe(800);
  expect(result.height).toBe(1000);
  expect(Math.abs(result.duration - result.source / 1.15)).toBeLessThanOrEqual(
    2 / 60,
  );
  expect(errors).toEqual([]);
});

test("配色と言語のプレビュー・取消・保存・復元", async ({ page }, testInfo) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const root = page.locator("html");
  await page.goto("./");
  await expect(root).toHaveAttribute("data-theme", "steel");
  await button("設定").click();
  await page.getByLabel("Copper").check();
  await page.getByLabel("English").check();
  await expect(root).toHaveAttribute("data-theme", "copper");
  await expect(button("Record")).toBeAttached();
  await page.keyboard.press("r");
  await page.keyboard.press("Escape");
  await expect(root).toHaveAttribute("lang", "ja");
  await expect(root).toHaveAttribute("data-theme", "steel");
  await button("設定").click();
  const dialog = page.getByRole("dialog");
  await page.getByLabel("Copper").check();
  await page.getByLabel("English").check();
  await dialog.click({ position: { x: 8, y: 12 } });
  await expect(dialog).toBeVisible();
  await page.mouse.click(10, 10);
  await expect(dialog).toBeHidden();
  await expect(root).toHaveAttribute("lang", "ja");
  await expect(root).toHaveAttribute("data-theme", "steel");
  await button("設定").click();
  await page.screenshot({ path: testInfo.outputPath("steel.png") });
  await page.getByLabel("Copper").check();
  await page.getByLabel("English").check();
  await page.screenshot({ path: testInfo.outputPath("copper.png") });
  await button("Save").click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "copper");
  await expect(root).toHaveAttribute("lang", "en");
  await expect(button("Record")).toBeVisible();
  await page.locator("header button").filter({ hasText: "Edit" }).click();
  await expect(page.getByText("Export MP4")).toBeVisible();
  await button("Settings").click();
  await page.getByLabel("Steel").check();
  await page.getByLabel("日本語").check();
  await button("保存").click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("パネルの移動、サイズ、保存、名前入力と履歴", async ({
  page,
}, testInfo) => {
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto("./");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("録画").click();
  const position = async (id: string) =>
    (await page.locator(".pane-" + id).boundingBox())!;
  async function move(from: string, to: string, x: number, y: number) {
    const dest = await position(to),
      src = await position(from);
    await page.mouse.move(src.x + 50, src.y + 16);
    await page.mouse.down();
    await page.mouse.move(dest.x + dest.width * x, dest.y + dest.height * y, {
      steps: 10,
    });
    await page.mouse.up();
  }
  await expect(page.getByText("1600×2000 → 1600×2000")).toBeVisible();
  const game = page.frames()[1];
  await move("inspector", "preview", 0.5, 0.5);
  await expect.poll(async () => (await position("inspector")).x).toBe(0);
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await position("preview")).x).toBe(0);
  await page.keyboard.press("Control+Shift+z");
  await expect.poll(async () => (await position("inspector")).x).toBe(0);
  expect(page.frames()[1] === game).toBeTruthy();
  const divider = (await page.locator(".divider").boundingBox())!;
  const width = (await position("inspector")).width;
  await page.mouse.move(divider.x + 3, divider.y + 30);
  await page.mouse.down();
  await page.mouse.move(divider.x - 67, divider.y + 30, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(async () => (await position("inspector")).width)
    .toBe(width - 70);
  await page.keyboard.press("Meta+z");
  await expect
    .poll(async () => (await position("inspector")).width)
    .toBe(width);
  await page.locator("header button").filter({ hasText: "編集" }).click();
  const name = page.getByLabel("動画名");
  const before = await name.inputValue();
  await name.fill("予告編");
  await page.keyboard.press("Control+z");
  await expect(name).toHaveValue(before);
  await page.keyboard.press("Control+y");
  await expect(name).toHaveValue("予告編");
  await page.locator(".pane-preview .pane-title").click();
  await page.keyboard.press("Meta+z");
  await expect(name).toHaveValue(before);
  await button("新規").click();
  await expect(name).not.toHaveValue(before);
  await page.keyboard.press("Control+z");
  await expect(name).toHaveValue(before);
  await move("tracks", "inspector", 0.45, 0.96);
  await expect
    .poll(async () => (await position("tracks")).x)
    .toBeGreaterThan(500);
  await page.screenshot({ path: testInfo.outputPath("layout.png") });
  await button("レイアウト").click();
  await page.getByLabel("配置名", { exact: true }).fill("確認用");
  await button("名前を付けて保存").click();
  await expect(
    page.getByLabel("保存済みの配置").locator("option:checked"),
  ).toHaveText("確認用");
  await button("閉じる").click();
  await page.reload();
  await expect
    .poll(async () => (await position("tracks")).x)
    .toBeGreaterThan(500);
  await button("レイアウト").click();
  await page.getByLabel("保存済みの配置").selectOption({ label: "標準" });
  await button("閉じる").click();
  await expect.poll(async () => (await position("tracks")).x).toBe(0);
  expect(errors).toEqual([]);
});

test("独自の選択メニューと色入力", async ({ page }, testInfo) => {
  await page.goto("./");
  await page.getByRole("button", { name: "録画", exact: true }).click();
  const fps = page.getByRole("combobox", { name: "fps" });
  await expect(fps).toHaveCSS("appearance", "base-select");
  await fps.click();
  await expect(page.locator("select:open")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("select.png") });
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(fps).toHaveValue("30");
  await fps.selectOption("60");
  const color = page.getByRole("button", { name: "背景色" });
  await color.click();
  const picker = page.getByRole("dialog", { name: "背景色" });
  await expect(picker).toBeInViewport();
  const hex = picker.getByLabel("HEX");
  const before = await hex.inputValue();
  await hex.fill("ffffff");
  await picker.getByLabel("HEX").press("Enter");
  for (const name of ["R", "G", "B"])
    await expect(
      picker.getByRole("spinbutton", { name, exact: true }),
    ).toHaveAttribute("aria-valuenow", "255");
  expect(await picker.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
    0,
  );
  await hex.fill("123456");
  await hex.press("Enter");
  await expect(color).toHaveText("#123456");
  await picker
    .getByRole("spinbutton", { name: "R", exact: true })
    .press("ArrowUp");
  await expect(color).toHaveText("#133456");
  await picker.locator('button.vn-num-step[data-side="dec"]').first().click();
  await expect(color).toHaveText("#123456");
  await picker.locator('button.vn-num-step[data-side="inc"]').first().click();
  await expect(color).toHaveText("#133456");
  await page.screenshot({ path: testInfo.outputPath("colors.png") });
  await hex.fill("xyz");
  await hex.press("Enter");
  await expect(hex).toHaveAttribute("aria-invalid", "true");
  await expect(color).toHaveText("#133456");
  await hex.fill(before);
  await hex.press("Enter");
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
});

test("ヘッダー左端の録画ボタンとタイムライン選択の数値復元", async ({
  page,
}) => {
  await page.goto("./");
  const header = page.locator("header");
  await expect(header).not.toContainText("Video Cutlet");
  await expect(header.locator(":scope > :first-child")).toHaveAccessibleName(
    "録画",
  );
  await page.locator("header button").filter({ hasText: "編集" }).click();
  const heading = page.locator("summary").filter({ hasText: "タイムライン" });
  const timeline = page.getByRole("combobox", { name: "タイムライン" });
  await heading.click();
  await expect(timeline).toBeHidden();
  await page.screenshot({ path: test.info().outputPath("collapsed.png") });
  await heading.click();
  await expect(timeline).toBeVisible();
  const first = await timeline.inputValue();
  const name = page.getByLabel("動画名");
  const original = await name.inputValue();
  await page.getByRole("button", { name: "新規", exact: true }).click();
  await expect(name).not.toHaveValue(original);
  await timeline.selectOption(first);
  await expect(name).toHaveValue(original);
});

test("デザインガイドの配色とカラーピッカー", async ({ page }, testInfo) => {
  await page.goto("./design.html");
  await page.getByRole("button", { name: "Copper" }).click();
  await expect(page.locator(".palette")).toContainText("#e89d74");
  await page.getByRole("button", { name: "文字色" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("HEX").fill("#ffffff");
  await picker.getByLabel("HEX").press("Enter");
  for (const name of ["R", "G", "B"])
    await expect(
      picker.getByRole("spinbutton", { name, exact: true }),
    ).toHaveAttribute("aria-valuenow", "255");
  expect(await picker.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
    0,
  );
  await page.screenshot({ path: testInfo.outputPath("guide.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "初期値に戻す" }).click();
  await expect(page.getByRole("button", { name: "文字色" })).toHaveText(
    "#FFCC66",
  );
});

test("入力欄のフォーカス・エラー・無効・読み取り専用", async ({
  page,
}, testInfo) => {
  await page.goto("./design.html");
  const normal = page.getByRole("textbox", { name: "通常" });
  const disabled = page.getByRole("textbox", { name: "無効" });
  const readonly = page.getByRole("textbox", { name: "読み取り専用" });
  const hex = page.getByRole("textbox", { name: "HEX 入力" });
  const background = async (locator: typeof normal) =>
    locator.evaluate((el) => getComputedStyle(el).backgroundColor);
  for (const theme of ["Steel", "Copper"]) {
    await page.getByRole("button", { name: theme }).click();
    await expect(disabled).toBeDisabled();
    await expect(readonly).not.toBeEditable();
    const initial = await background(normal);
    const muted = await background(disabled);
    expect(muted).not.toBe(initial);
    await disabled.hover();
    expect(await background(disabled)).toBe(muted);
    await normal.hover();
    expect(await background(normal)).not.toBe(initial);
    await normal.focus();
    await expect(normal).toHaveCSS("outline-width", "1px");
    await page.keyboard.press("Tab");
    await expect(readonly).toBeFocused();
    await hex.fill("zz");
    await expect(hex).toHaveAccessibleDescription(/6 桁/);
    await expect(hex).toHaveCSS("outline-width", "1px");
    await expect(hex).toHaveCSS("box-shadow", "none");
    await hex.blur();
    await expect(hex).not.toHaveCSS("box-shadow", "none");
    await page.screenshot({
      path: testInfo.outputPath(theme + "-states.png"),
      fullPage: true,
    });
    await hex.fill("#abcdef");
    await expect(hex).toHaveAttribute("aria-invalid", "false");
    await expect(hex).toHaveCSS("box-shadow", "none");
  }
});

test("ガイドの表示密度と英語見本を切り替えても入力値を保つ", async ({
  page,
}, testInfo) => {
  await page.goto("./design.html");
  await page.getByLabel("動画名").fill("Demo");
  await page.getByRole("button", { name: "English" }).click();
  for (const [mode, font, header, pane, height] of [
    ["Compact", 11, 36, 22, 20],
    ["Comfortable", 13, 52, 30, 28],
    ["Standard", 12, 44, 26, 24],
  ] as const) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    const field = page.getByLabel("Video name");
    const trial = page
      .getByRole("group", { name: "現行" })
      .getByRole("spinbutton", { name: "Volume" });
    await expect(trial).toHaveCSS("height", height + "px");
    await expect(field).toHaveValue("Demo");
    await expect(field).toHaveCSS("font-size", font + "px");
    await expect(page.locator("header")).toHaveCSS("height", header + "px");
    await expect(page.locator(".sample-title")).toHaveCSS(
      "height",
      pane + "px",
    );
    expect(Math.round((await field.boundingBox())!.height)).toBe(height);
    await page.screenshot({
      path: testInfo.outputPath(mode + ".png"),
      fullPage: true,
    });
  }
});

test("音声の変更前と現行で値を共有し、無効状態と初期化を確認する", async ({
  page,
}, testInfo) => {
  await page.goto("./design.html");
  const live = page.getByRole("group", { name: "変更前" });
  const trial = page.getByRole("group", { name: "現行" });
  const volume = trial.getByRole("spinbutton");
  const toggle = trial.getByRole("switch");
  await live.getByRole("slider").press("ArrowRight");
  await expect(volume).toHaveAttribute("aria-valuenow", "76");
  await toggle.click();
  await expect(live.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Copper" }).click();
  await expect(volume).toHaveAccessibleName("Volume");
  await expect(volume).toHaveAttribute("aria-valuenow", "76");
  await page.getByRole("switch", { name: "無効状態を表示" }).click();
  await expect(toggle).toBeDisabled();
  await expect(live.getByRole("slider")).toBeDisabled();
  await page.getByRole("button", { name: "初期値に戻す" }).click();
  await expect(toggle).toBeChecked();
  await expect(volume).toHaveAttribute("aria-valuenow", "75");
  await page
    .locator("#comparison")
    .screenshot({ path: testInfo.outputPath("comparison.png") });
});

test("録画設定のスイッチとドラッグを操作単位で戻せる", async ({
  page,
}, testInfo) => {
  await page.goto("./");
  await page.getByRole("button", { name: "録画", exact: true }).click();
  const toggle = page.getByRole("switch", {
    name: "録画したらすぐタイムラインに入れる",
  });
  const initial = await toggle.isChecked();
  await toggle.click();
  expect(await toggle.isChecked()).toBe(!initial);
  await toggle.press("Control+z");
  expect(await toggle.isChecked()).toBe(initial);
  await page
    .getByText("録画したらすぐタイムラインに入れる", { exact: true })
    .click();
  expect(await toggle.isChecked()).toBe(!initial);
  await toggle.press("Control+z");
  const width = page
    .getByRole("spinbutton", { name: "幅", exact: true })
    .first();
  await width.scrollIntoViewIfNeeded();
  const old = await width.getAttribute("aria-valuenow");
  const box = (await width.boundingBox())!;
  const move = (x: number) =>
    page.mouse.move(box.x + box.width * x, box.y + box.height / 2);
  await move(0.45);
  await page.mouse.down();
  await move(0.55);
  await page.waitForTimeout(500);
  await move(0.65);
  await page.mouse.up();
  const value = await width.getAttribute("aria-valuenow");
  expect(value).not.toEqual(old);
  await width.press("Control+z");
  await expect(width).toHaveAttribute("aria-valuenow", old!);
  await move(0.45);
  await page.mouse.down();
  await move(0.55);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(width).toHaveAttribute("aria-valuenow", old!);
  await width.press("Control+Shift+z");
  await expect(width).toHaveAttribute("aria-valuenow", value!);
  await page.screenshot({ path: testInfo.outputPath("vernia.png") });
  await width.press("Control+z");
});

test("レイヤーの重なり・移動・音声とロックを保存して書き出す", async ({
  page,
}, testInfo) => {
  await page.goto("./");
  await page.getByRole("button", { name: /^編集/ }).click({ timeout: 5000 });
  await page.getByText("新規", { exact: true }).click();
  await expect(page.getByText(/^(上下に余白|カード|＋ BGM)$/)).toHaveCount(0);
  const input = page.locator(".library input[type=file]");
  await input.evaluate(async (el) => {
    const files = new DataTransfer();
    for (const color of ["red", "blue"]) {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext("2d")!;
      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, {
        mimeType: "video/mp4;codecs=avc1.42001f",
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      const stopped = new Promise<void>(
        (resolve) => (recorder.onstop = () => resolve()),
      );
      recorder.start();
      ctx.fillStyle = color;
      for (let i = 0; i < 15; i++) {
        ctx.fillRect(0, 0, 320, 240);
        await new Promise((r) => setTimeout(r, 40));
      }
      recorder.stop();
      await stopped;
      stream.getTracks().forEach((t) => t.stop());
      files.items.add(
        new File(chunks, [color, "mp4"].join("."), { type: "video/mp4" }),
      );
    }
    const audio = new Uint8Array(8044),
      v = new DataView(audio.buffer);
    audio.set(new TextEncoder().encode("RIFF    WAVEfmt "));
    audio.set(new TextEncoder().encode("data"), 36);
    for (const [i, n] of [
      [4, 8036],
      [16, 16],
      [24, 8000],
      [28, 8000],
      [40, 8000],
    ])
      v.setUint32(i, n, true);
    for (const [i, n] of [
      [20, 1],
      [22, 1],
      [32, 1],
      [34, 8],
    ])
      v.setUint16(i, n, true);
    for (let i = 44; i < audio.length; i++)
      audio[i] = 128 + 40 * Math.sin(i * 0.3);
    files.items.add(new File([audio], "tone.wav", { type: "audio/wav" }));
    (el as HTMLInputElement).files = files.files;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.locator('.library input[value="tone.wav"]')).toHaveCount(1);
  for (const name of ["red.mp4", "blue.mp4", "tone.wav"])
    await page
      .locator("article")
      .filter({ has: page.locator('input[value="' + name + '"]') })
      .getByText("＋ タイムラインに追加")
      .click();
  const rows = page.locator(".layer-row");
  await expect(rows).toHaveCount(3);
  // 変形の欄は、選んだ動画にだけ出す。
  const fill = page.getByRole("button", { name: "全面", exact: true });
  await expect(fill).toHaveCount(0);
  await rows.nth(1).locator(".layer-name").click();
  await expect(fill).toHaveCount(1);
  await rows.first().locator(".layer-name").click();
  const blue = () =>
    page
      .locator(".area canvas")
      .evaluate(
        (el: HTMLCanvasElement) =>
          el.getContext("2d")!.getImageData(160, 120, 1, 1).data[2],
      );
  await expect.poll(blue).toBeGreaterThan(200);
  await rows.nth(1).getByLabel("映像を非表示").click();
  await expect.poll(blue).toBeLessThan(50);
  await expect(page.locator(".video-frame")).toHaveCount(1);
  await rows.nth(2).getByLabel("映像を非表示").click();
  await expect(page.locator(".video-frame")).toHaveCount(0);
  await rows.nth(2).getByLabel("映像を非表示").click();
  await expect(page.locator(".video-frame")).toHaveCount(1);
  await rows.nth(1).getByLabel("映像を非表示").click();
  // 手前の青だけを右へ動かすと、左側に奥の赤が見える。位置はクリップごとに保存される。
  await rows.nth(1).locator(".layer-name").click();
  await page.waitForTimeout(200);
  const movie = (await page.locator(".video-frame").boundingBox())!;
  const middle = [movie.x + movie.width / 2, movie.y + 20] as const;
  await page.mouse.move(...middle);
  await page.mouse.down();
  await page.mouse.move(middle[0] + movie.width / 2, middle[1], { steps: 4 });
  await page.mouse.up();
  const red = () =>
    page.locator(".area canvas").evaluate((el: HTMLCanvasElement) => {
      const g = el.getContext("2d")!;
      return [80, 240].map((x) => g.getImageData(x, 120, 1, 1).data[0] > 200);
    });
  await expect.poll(red).toEqual([true, false]);
  await page.screenshot({ path: testInfo.outputPath("layer-transform.png") });
  const transforms = () =>
    page.evaluate(async () => {
      const r = await fetch("projects/test/data/project.json");
      const p = await r.json();
      return p.lines[p.index].project.clips.map(
        (c: { transform: { game: number[] } }) => c.transform.game[0],
      );
    });
  await expect.poll(transforms).toEqual([0, 0.5, 0]);
  // 複製したクリップは、元のクリップと別々に動く。
  await page.keyboard.press("Meta+d");
  await expect(rows).toHaveCount(4);
  await page
    .getByRole("spinbutton", { name: "横", exact: true })
    .press("ArrowRight");
  await expect.poll(transforms).toEqual([0, 0.51, 0.5, 0]);
  for (let n = 0; n < 3; n++) await page.keyboard.press("Control+z");
  await expect(rows).toHaveCount(3);
  await expect.poll(transforms).toEqual([0, 0, 0]);
  const clip = rows.first().locator(".clip");
  const box = (await clip.boundingBox())!;
  const video = (await rows.nth(1).locator(".clip").boundingBox())!;
  const back = (await rows.nth(2).locator(".clip").boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 16);
  await page.mouse.down();
  await page.keyboard.down("Shift");
  const end = Math.max(video.x + video.width, back.x + back.width);
  const near = box.x + Math.round(end - box.x);
  await page.mouse.move(near + 25, box.y + 16);
  expect((await clip.boundingBox())!.x).toBeCloseTo(end, 0);
  await page.mouse.move(near + 32, box.y + 16);
  expect((await clip.boundingBox())!.x).toBeCloseTo(near + 12, 0);
  await page.keyboard.up("Shift");
  await page.mouse.move(near + 25, box.y + 16);
  expect((await clip.boundingBox())!.x).toBeCloseTo(near + 5, 0);
  await page.mouse.up();
  await page.keyboard.press("Control+z");
  expect((await clip.boundingBox())!.x).toBeCloseTo(box.x, 0);
  await page.mouse.move(box.x + 20, box.y + 16);
  await page.mouse.down();
  await page.mouse.move(box.x + 50, box.y + 52);
  await page.mouse.up();
  await expect(rows.nth(1)).toContainText("tone.wav");
  await expect(page.locator("footer output")).toContainText("1.50");
  await rows.nth(1).getByLabel("ロック").click();
  await page.keyboard.press("Delete");
  await expect(rows).toHaveCount(3);
  // 保存が終わる前に読み込み直すと、ロックする前の状態に戻る。
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await (
          await fetch("projects/test/data/project.json")
        ).json();
        return db.lines[db.index].project.clips.map(
          (c: { locked?: boolean }) => !!c.locked,
        );
      }),
    )
    .toEqual([false, true, false]);
  await page.reload();
  await expect(rows.nth(1).getByLabel("ロック")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.screenshot({ path: testInfo.outputPath("layers.png") });
  const download = page.waitForEvent("download", { timeout: 15000 });
  await page.getByText("MP4 を書き出す").click();
  await download;
  const levels = await page.evaluate(async () => {
    const ctx = new OfflineAudioContext(1, 48000, 48000);
    const buffer = await ctx.decodeAudioData(
      await (await fetch(document.querySelector("a")!.href)).arrayBuffer(),
    );
    const samples = buffer.getChannelData(0);
    return [0.2, 0.8].map((t) =>
      Math.max(
        ...samples.slice(t * buffer.sampleRate, t * buffer.sampleRate + 1000),
      ),
    );
  });
  expect(levels[0]).toBeLessThan(0.01);
  expect(levels[1]).toBeGreaterThan(0.1);
});

test("Shift 移動は両端の最短距離と表示倍率を使い、負の開始位置を避ける", async () => {
  const { snapAt } = await import("./src/snap");
  expect(snapAt(1.05, 1, [2, 4], 100)).toBe(1);
  expect(snapAt(2.94, 1, [2, 4], 100)).toBe(3);
  expect(snapAt(2.05, 1, [2, 4], 200)).toBe(2.05);
  expect(snapAt(2.05, 1, [2, 2.07], 100)).toBe(2.07);
  expect(snapAt(0.01, 1, [0.99], 100)).toBe(0.01);
});

test("レイヤー変形枠の表示", async ({ page }, testInfo) => {
  await page.goto("./design.html");
  const preview = page.locator(".transform-demo .screen");
  await preview.screenshot({ path: testInfo.outputPath("frame.png") });
  const corners = preview.locator(".scale");
  await expect(corners).toHaveCount(4);
  await expect(preview.locator(".rotate")).toHaveCount(4);
  const frameBox = (await preview.locator(".video-frame").boundingBox())!;
  const cornerBox = (await corners.first().boundingBox())!;
  expect(cornerBox.x + cornerBox.width / 2).toBeCloseTo(frameBox.x, 0);
  expect(cornerBox.y + cornerBox.height / 2).toBeCloseTo(frameBox.y, 0);
  await expect(preview.locator(".video-frame svg")).toHaveCSS(
    "pointer-events",
    "none",
  );
  const sizes = await corners
    .first()
    .evaluate((el) => [
      el.clientWidth,
      parseFloat(getComputedStyle(el, "::before").width),
    ]);
  expect(sizes[0]).toBeGreaterThanOrEqual(12);
  expect(sizes[1]).toBeLessThan(sizes[0]);
});

test("動画レイヤーを 1 つずつ選んで動かす", async ({ page }) => {
  const { fitBox, layerAt } = await import("./src/layerGeometry");
  expect(fitBox([0, 0, 1, 1], [200, 100], [100, 100])).toEqual([
    0, 0.25, 1, 0.5,
  ]);
  expect(fitBox([0, 0, 1, 1], [100, 101], [100, 100])).toEqual([0, 0, 1, 1]);
  // 90° 回した横長の枠は、縦長の範囲で当たる。
  const turned = [{ value: { game: [0, 0.4, 1, 0.2], zoom: 1, rotation: 90 } }];
  expect(layerAt(turned, [50, 5], [100, 100])).toBe(turned[0]);
  expect(layerAt(turned, [5, 50], [100, 100])).toBeUndefined();

  await page.goto("./design.html");
  const demo = page.locator(".layer-demo");
  await demo.scrollIntoViewIfNeeded();
  const screen = (await demo.locator(".screen").boundingBox())!;
  const at = (x: number, y: number) => [screen.x + x, screen.y + y] as const;
  const left = async (id: string) =>
    (await demo.locator(".screen > span", { hasText: id }).boundingBox())!.x -
    screen.x;
  const chosen = (id: string) =>
    expect(demo.locator("p")).toContainText("選択中: " + id);
  const drag = async (
    from: readonly [number, number],
    to: readonly [number, number],
  ) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 4 });
  };
  // 240×180 の画面。手前は横 132〜216px、奥は 80% で横 24〜216px。
  await page.mouse.click(...at(60, 130));
  await chosen("奥");
  // 枠の中のドラッグは、手前に重なりがあっても選んだレイヤーを動かす。
  await drag(at(170, 50), at(180, 50));
  await page.mouse.up();
  await chosen("奥");
  expect(await left("奥")).toBeCloseTo(34, 0);
  expect(await left("手前")).toBeCloseTo(132, 0);
  // クリックは一番手前を選ぶ。
  await page.mouse.click(...at(170, 50));
  await chosen("手前");
  // 枠の外にある別のレイヤーは、選ぶのと同時に動かせる。
  await drag(at(60, 130), at(50, 130));
  await page.mouse.up();
  await chosen("奥");
  expect(await left("奥")).toBeCloseTo(24, 0);
  // Shift で、もう一方のレイヤーの左端（24px）に合う。
  await page.mouse.click(...at(170, 50));
  await chosen("手前");
  await drag(at(170, 50), at(170 - 103, 60));
  expect(await left("手前")).toBeCloseTo(29, 0);
  await page.keyboard.down("Shift");
  await expect(demo.locator(".snap-guides .vertical")).toHaveCount(1);
  expect(await left("手前")).toBeCloseTo(24, 0);
  await page.keyboard.up("Shift");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await left("手前")).toBeCloseTo(132, 0);
});

test("回転した変形枠のハンドルは枠の角に付く", async ({ page }) => {
  const { placeHandles, scaleCursor } = await import("./src/transformHandles");
  type Vec = [number, number];
  // 1 つでも見えていれば、余白の中の角も見えない角も動かさない。
  const partly: Vec[] = [
    [-60, 80],
    [120, -300],
    [80, 500],
    [260, 120],
  ];
  expect(placeHandles([100, 100], partly, [200, 200], [100, 24])).toEqual(
    partly,
  );
  // 四隅とも見えないときは、中心と結ぶ線に沿って戻す。
  const hidden: Vec[] = [
    [-300, 300],
    [-300, -300],
    [500, 300],
    [500, -100],
  ];
  const [[x, y]] = placeHandles([100, 100], hidden, [200, 200], [24, 24]);
  expect(x).toBeCloseTo(-4);
  expect(y).toBeCloseTo(152);
  // 中心も角も見えないときも、見える範囲に収める。
  const [far] = placeHandles([-300, 100], [[-500, 50]], [200, 200], [24, 24]);
  expect(far[0]).toBeCloseTo(-4);
  expect(far[1]).toBeGreaterThanOrEqual(-4);
  expect(scaleCursor(45)).toBe("nwse-resize");
  expect(scaleCursor(-45)).toBe("nesw-resize");
  expect(scaleCursor(135 + 45)).toBe("ew-resize");

  await page.goto("./design.html");
  const demo = page
    .locator(".transform-demo")
    .filter({ has: page.locator(".video-transform") });
  await demo.getByRole("spinbutton", { name: "回転 (°)" }).press("Enter");
  const angle = demo.getByRole("textbox", { name: "回転 (°)" });
  await angle.fill("-27");
  await angle.press("Enter");
  // 枠の四隅の実際の位置を、回転後の DOM の行列から求めて比べる。
  const gaps = await demo.locator(".screen").evaluate((screen) => {
    const root = screen.getBoundingClientRect(),
      frame = screen.querySelector<HTMLElement>(".video-frame")!,
      m = new DOMMatrix(getComputedStyle(frame).transform),
      w = frame.offsetWidth / 2,
      h = frame.offsetHeight / 2,
      box = frame.getBoundingClientRect();
    const cx = box.x + box.width / 2 - root.x,
      cy = box.y + box.height / 2 - root.y;
    return [...screen.querySelectorAll<HTMLElement>(".scale, .rotate")].map(
      (el) =>
        Math.min(
          ...[-1, 1].flatMap((i) =>
            [-1, 1].map((j) => {
              const p = m.transformPoint({ x: i * w, y: j * h });
              return Math.hypot(
                cx + p.x - parseFloat(el.style.left),
                cy + p.y - parseFloat(el.style.top),
              );
            }),
          ),
        ),
    );
  });
  expect(gaps).toHaveLength(8);
  expect(Math.max(...gaps)).toBeLessThan(1);
});

test("Shift で変形を画面の端・中央・15° 刻みに合わせる", async ({
  page,
}, testInfo) => {
  const { extent, screenLines, snapMove, snapRotation, snapZoom } =
    await import("./src/transformSnap");
  const lines = screenLines([200, 100]);
  // 左端は 7px で合い、9px では合わない。上下は中央に合う。
  expect(snapMove([47, 53], [40, 20], lines)).toEqual({
    center: [40, 50],
    guides: { x: [0], y: [50] },
  });
  expect(snapMove([49, 53], [40, 20], lines).center).toEqual([49, 50]);
  // 複数の線に重なったときは、すべて示す。
  expect(snapMove([57, 53], [50, 20], lines).guides.x).toEqual([0, 100]);
  const turned = extent(30, 10, 90);
  expect(turned[0]).toBeCloseTo(10);
  expect(turned[1]).toBeCloseTo(30);
  const fit = snapZoom(1.95, [100, 50], [50, 20], [200, 100], 54);
  expect(fit).toEqual({ zoom: 2, guides: { x: [0, 200], y: [] } });
  expect(snapZoom(1.5, [100, 50], [50, 20], [200, 100], 54).zoom).toBe(1.5);
  expect([-187, -8, 7, 8, 179].map(snapRotation).map((n) => n + 0)).toEqual([
    -180, -15, 0, 15, -180,
  ]);

  await page.goto("./design.html");
  const demo = page
    .locator(".transform-demo")
    .filter({ has: page.locator(".video-transform") });
  await demo.locator(".screen").scrollIntoViewIfNeeded();
  const screen = (await demo.locator(".screen").boundingBox())!;
  const frame = demo.locator(".video-frame"),
    guides = demo.locator(".snap-guides i");
  const value = (name: string) => demo.getByRole("spinbutton", { name });
  // 240×180 の画面に 65% の枠。左端までの距離は 42px。
  const box = (await frame.boundingBox())!;
  expect(box.x - screen.x).toBeCloseTo(42, 0);
  const x = box.x + 60,
    y = box.y + 40;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 37, y + 14, { steps: 4 });
  expect((await frame.boundingBox())!.x - screen.x).toBeCloseTo(5, 0);
  await expect(guides).toHaveCount(0);
  // ポインターを止めたまま Shift を押すと合い、離すと戻る。
  await page.keyboard.down("Shift");
  await expect(guides).toHaveCount(1);
  expect((await frame.boundingBox())!.x - screen.x).toBeCloseTo(0, 1);
  await demo.screenshot({ path: testInfo.outputPath("snap.png") });
  await page.keyboard.up("Shift");
  await expect(guides).toHaveCount(0);
  expect((await frame.boundingBox())!.x - screen.x).toBeCloseTo(5, 0);
  await page.mouse.move(x, y);
  await page.mouse.up();

  // 右下の角を画面の角の 4px 手前まで引くと 100% になる。
  const handle = (await demo.locator(".scale").last().boundingBox())!;
  const hx = handle.x + handle.width / 2,
    hy = handle.y + handle.height / 2;
  await page.keyboard.down("Shift");
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.mouse.move(screen.x + 237, screen.y + 177, { steps: 4 });
  await expect(value("倍率")).toHaveAttribute("aria-valuenow", "100");
  await expect(guides).toHaveCount(4);
  await page.mouse.move(hx, hy, { steps: 4 });
  await page.mouse.up();
  await expect(guides).toHaveCount(0);

  // 左上の角の外側を持ち、約 40° 回すと 45° になる。
  const corner = (await demo.locator(".scale").first().boundingBox())!;
  const ox = screen.x + 120,
    oy = screen.y + 90,
    rx = corner.x + corner.width / 2 - 10 - ox,
    ry = corner.y + corner.height / 2 - 10 - oy,
    turn = (40 * Math.PI) / 180;
  await page.mouse.move(ox + rx, oy + ry);
  await page.mouse.down();
  await page.mouse.move(
    ox + rx * Math.cos(turn) - ry * Math.sin(turn),
    oy + rx * Math.sin(turn) + ry * Math.cos(turn),
    { steps: 4 },
  );
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(value("回転 (°)")).toHaveAttribute("aria-valuenow", "45");
});

test("配置モードの文字を Shift で画面の中央に合わせる", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: /^編集/ }).click();
  await page.getByText("＋ 文字").click();
  const button = page.getByRole("button", { name: "配置モード" });
  if (!(await button.getAttribute("class"))?.includes("on"))
    await button.click();
  const screen = (await page.locator(".screen").boundingBox())!;
  const guides = page.locator(".snap-guides i");
  // 追加した文字は横の中央にある。まず横へずらし、中央の近くへ戻す。
  const saved = () =>
    page.evaluate(async () => {
      const r = await fetch("/__studio/projects/test/data/project.json");
      const p = (await r.json()) as {
        lines: { project: { visual: { items: { x: number; y: number }[] } } }[];
        index: number;
      };
      return p.lines[p.index].project.visual.items.at(-1)!;
    });
  await expect.poll(async () => (await saved())?.x).toBe(0.5);
  const at = await saved();
  const x = screen.x + screen.width * at.x,
    y = screen.y + screen.height * at.y;
  await page.waitForTimeout(200);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 3, { steps: 4 });
  await expect(guides).toHaveCount(0);
  await page.mouse.move(x + 6, y + 3, { steps: 4 });
  await page.keyboard.down("Shift");
  await expect(guides.first()).toBeVisible();
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(guides).toHaveCount(0);
  await expect.poll(async () => (await saved()).x).toBeCloseTo(0.5, 4);
});
