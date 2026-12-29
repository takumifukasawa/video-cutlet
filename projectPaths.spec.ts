import { test, expect } from "@playwright/test";
import { posix, win32 } from "node:path";
import { folderTitle, insideGame, validProjectId } from "./projectPaths.mjs";
import { moveToTrash } from "./projectTrash.mjs";

test("Windows のゲームフォルダでは区切りとドライブを考慮する", () => {
  const root = "C:\\制作\\デモ";
  expect(folderTitle(root, win32)).toBe("制作/デモ");
  expect(insideGame(root, root + "\\dist\\index.html", win32)).toBe(true);
  expect(insideGame(root, root + "2\\index.html", win32)).toBe(false);
  expect(insideGame(root, "D:\\制作\\デモ\\index.html", win32)).toBe(false);
  expect(insideGame(root, "C:\\制作", win32)).toBe(false);
  expect(insideGame("/games/demo", "/games/demo/index.html", posix)).toBe(true);
  expect(insideGame("/games/demo", "/games/demo2/index.html", posix)).toBe(
    false,
  );
});

test("Windows の予約名は ID として使わず、連番付きの ID は使える", () => {
  for (const id of ["con", "NuL", "AUX", "prn", "COM9", "LPT³"]) {
    expect(validProjectId(id, "win32")).toBe(false);
    expect(validProjectId(id + "-2", "win32")).toBe(true);
    expect(validProjectId(id, "darwin")).toBe(true);
  }
  expect(validProjectId("旅行", "win32")).toBe(true);
  expect(validProjectId("..\\旅行", "win32")).toBe(false);
});

test("Windows でゴミ箱に移せなかったときは失敗を返す", async () => {
  const folder = "C:\\制作 ' $test\\録画";
  let calls = 0;
  await expect(
    moveToTrash(
      folder,
      "win32",
      async (
        command: string,
        args: string[],
        options: { env: NodeJS.ProcessEnv },
      ) => {
        calls++;
        expect(command).toMatch(/\\powershell\.exe$/i);
        expect(args.join(" ")).toContain("SendToRecycleBin");
        expect(args.join(" ")).not.toContain(folder);
        expect(options.env.CUTLET_TRASH_TARGET).toBe(folder);
        throw Error("ごみ箱に移動できません");
      },
    ),
  ).rejects.toThrow("ごみ箱に移動できません");
  expect(calls).toBe(1);
});
