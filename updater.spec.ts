import { expect, test } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findUpdate, isNewer, pickRelease } from "./updater/check.mjs";
import { replaceable, replaceAfterExit, unpack } from "./updater/replace.mjs";
import { createKeys, sha256, signManifest } from "./updater/signature.mjs";

const app = "video-cutlet",
  name = "app.zip";
let root = "";
test.beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "cutlet-update-"));
});
test.afterEach(() => rm(root, { recursive: true, force: true }));

test("いちばん新しい公開済みのバージョンを選ぶ", () => {
  expect(isNewer("1.10.0", "1.9.9")).toBe(true);
  expect(isNewer("1.2.3", "1.2.3")).toBe(false);
  expect(isNewer("1.2.4-beta", "1.2.3")).toBe(false);
  const release = (tag_name: string, more = {}) => ({ tag_name, ...more });
  const list = [
    release("video-cutlet-v0.9.0"),
    release("video-cutlet-v0.10.0"),
    release("video-cutlet-v0.11.0", { draft: true }),
    release("video-cutlet-v0.12.0", { prerelease: true }),
    release("other-v9.0.0"),
  ];
  expect(pickRelease(list, app, "0.9.0").version).toBe("0.10.0");
  expect(pickRelease(list, app, "0.10.0")).toBeNull();
});

test("署名と中身が合うものだけを受け取る", async () => {
  const { publicKey, privateKey } = createKeys();
  const body = Buffer.from("new app"),
    file = join(root, "source");
  await writeFile(file, body);
  const files = { [name]: { size: body.length, sha256: await sha256(file) } },
    good = signManifest({ app, version: "0.2.0", files }, privateKey);
  /** GitHub の代わりに答える。 */
  const update = (signed: string, sent: Buffer) =>
    findUpdate({
      config: {
        app,
        repo: "owner/repo",
        publicKey,
        updateFiles: { "darwin-arm64": name },
      },
      current: "0.1.0",
      target: "darwin-arm64",
      folder: join(root, "updates"),
      fetch: (async (url: string) => {
        if (url.endsWith("signed.json")) return new Response(signed);
        if (url.endsWith(name)) return new Response(new Uint8Array(sent));
        const assets = ["signed.json", name].map((name) => ({
          name,
          browser_download_url: "https://example.test/" + name,
        }));
        return Response.json([{ tag_name: app + "-v0.2.0", assets }]);
      }) as typeof fetch,
    });
  await expect(update(good, Buffer.from("bad app"))).rejects.toThrow("中身");
  await expect(update(good, Buffer.from("much longer"))).rejects.toThrow(
    "大きさ",
  );
  await expect(update(good.replace("0.2.0", "0.3.0"), body)).rejects.toThrow(
    "署名",
  );
  const other = signManifest(
    { app, version: "0.2.0", files },
    createKeys().privateKey,
  );
  await expect(update(other, body)).rejects.toThrow("署名");
  // 前のバージョンの正しい署名を、新しい Release に付け替えたもの。
  const old = signManifest({ app, version: "0.1.0", files }, privateKey);
  await expect(update(old, body)).rejects.toThrow("対象");
  const found = await update(good, body);
  expect(found!.version).toBe("0.2.0");
  expect(await readFile(found!.file)).toEqual(body);
});

test.describe("入れ替え", () => {
  test.skip(process.platform !== "darwin", "macOS の .app を使う");
  async function bundle(folder: string, version: string, id = "test.cutlet") {
    const path = join(root, folder, "Test App.app");
    await mkdir(join(path, "Contents/MacOS"), { recursive: true });
    await writeFile(
      join(path, "Contents/Info.plist"),
      `<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleShortVersionString</key><string>${version}</string><key>CFBundleExecutable</key><string>run</string></dict></plist>`,
    );
    await writeFile(join(path, "Contents/MacOS/run"), "#!/bin/sh\n", {
      mode: 0o755,
    });
    execFileSync("codesign", ["--force", "--sign", "-", path], {
      stdio: "pipe",
    });
    return path;
  }
  async function zip(path: string) {
    const file = join(root, "next.zip");
    await rm(file, { force: true });
    execFileSync("ditto", ["-c", "-k", "--keepParent", path, file]);
    return file;
  }
  test("動いているアプリの終了を待って入れ替える", async () => {
    const installed = await bundle("installed app's", "0.1.0"),
      file = await zip(await bundle("built", "0.2.0"));
    const options = {
      file,
      folder: join(root, "updates"),
      productName: "Test App",
      bundle: installed,
    };
    await expect(unpack({ ...options, version: "0.3.0" })).rejects.toThrow(
      "バージョン",
    );
    const next = await unpack({ ...options, version: "0.2.0" });
    expect(await replaceable(installed)).toBe(true);
    const running = spawn("sleep", ["30"]);
    const helper = replaceAfterExit({
      pid: running.pid,
      next,
      bundle: installed,
      reopen: false,
    });
    const ended = new Promise((done) => helper.once("exit", done));
    const version = () =>
      readFile(join(installed, "Contents/Info.plist"), "utf8");
    await new Promise((done) => setTimeout(done, 500));
    expect(await version()).toContain("0.1.0");
    running.kill();
    await ended;
    expect(await version()).toContain("0.2.0");
    execFileSync("codesign", ["--verify", "--strict", installed]);
    expect(await stat(next).catch(() => null)).toBeNull();
  });
  test("別のアプリには入れ替えない", async () => {
    const installed = await bundle("installed", "0.1.0"),
      file = await zip(await bundle("built", "0.2.0", "test.other"));
    await expect(
      unpack({
        file,
        folder: join(root, "updates"),
        productName: "Test App",
        version: "0.2.0",
        bundle: installed,
      }),
    ).rejects.toThrow("別のアプリ");
    expect(
      await replaceable("/private/x/AppTranslocation/a/Test App.app"),
    ).toBe(false);
  });
});

test("Windows は検証済み ZIP の場所を開き、終了時に Mac 用の入れ替えを行わない", async () => {
  const { setupAppUpdate } = await import("./updater/index.mjs");
  const config = JSON.parse(await readFile("release.config.json", "utf8"));
  const { EventEmitter } = await import("node:events");
  const app = Object.assign(new EventEmitter(), {
    isPackaged: true,
    getPath: () => root,
    getVersion: () => "0.1.0",
  });
  const opened: string[] = [];
  const file = join(root, "Video-Cutlet-win-x64.zip");
  const update = setupAppUpdate({
    electron: {
      app,
      dialog: { showMessageBox: async () => ({ response: 0 }) },
      shell: { showItemInFolder: (path: string) => opened.push(path) },
    },
    config,
    target: "win32-x64",
    lookup: async ({ target, config }: any) => {
      expect(config.updateFiles[target]).toBe("Video-Cutlet-win-x64.zip");
      return { version: "0.1.1", file };
    },
  });
  await update.ask();
  expect(update.state().status).toBe("archive");
  expect(opened).toEqual([file]);
  update.restart();
  app.emit("will-quit");
});
