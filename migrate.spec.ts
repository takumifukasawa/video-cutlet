import { test, expect } from "@playwright/test";
import { migrate, VERSION } from "./src/migrate";

const take = { id: "a", name: "A", width: 1600, height: 2000, duration: 10 };
const visual = { game: [0, 0, 1, 1], bg: "#101418", items: [{ text: "文字" }] };
const clip = { id: "1", take: "a", start: 0, end: 4, speed: 2 };

test("最初の形式の配置・変形・出力サイズを補う", () => {
  const old = {
    settings: { fps: 60 },
    takes: [take],
    lines: [
      {
        id: "l",
        name: "動画 1",
        project: {
          clips: [clip, { ...clip, id: "2" }],
          bgm: { asset: "b" },
          visual,
        },
      },
    ],
    index: 0,
  };
  const before = structuredClone(old);
  const next = migrate(old)!;
  expect(old).toEqual(before);
  expect(next.version).toBe(VERSION);
  const p = next.lines[0].project;
  expect(p.clips.map((c: any) => c.at)).toEqual([0, 2]);
  expect(p.clips[0]).toMatchObject({ ...clip, volume: 1, opacity: 1 });
  expect(p.frame).toEqual([1600, 2000]);
  expect(p.visual).toEqual({ ...visual, zoom: 1, rotation: 0 });
  expect(p.bgm).toEqual({ asset: "b" });
});

test("タイムライン共通の変形を各クリップへ写し、ほかの値は変えない", () => {
  const project = {
    clips: [{ ...clip, at: 3, volume: 0.4, opacity: 0.5, locked: true }],
    frame: [1080, 1920],
    bgm: { asset: "", fadeIn: 0.3 },
    visual: { ...visual, zoom: 1.5, rotation: 20 },
  };
  const old = { takes: [take], lines: [{ id: "l", name: "動画 1", project }] };
  const transform = { game: [0, 0, 1, 1], zoom: 1.5, rotation: 20 };
  // 1600×2000 の映像を 1080×1920 の枠に収めると、上下に 285px ずつ余る。
  const next = migrate(old)!;
  const [c] = next.lines[0].project.clips;
  [0, 285 / 1920, 1, 1350 / 1920].forEach((n, i) =>
    expect(c.transform.game[i]).toBeCloseTo(n),
  );
  c.transform.game = transform.game;
  expect(next).toEqual({
    ...old,
    version: VERSION,
    lines: [
      {
        ...old.lines[0],
        project: { ...project, clips: [{ ...project.clips[0], transform }] },
      },
    ],
  });
  // 角丸か影があるときは、枠の形を保つ。
  for (const style of [{ radius: 40 }, { shadow: true }]) {
    const styled = structuredClone(old);
    Object.assign(styled.lines[0].project.visual, style);
    expect(migrate(styled)!.lines[0].project.clips[0].transform).toEqual(
      transform,
    );
  }
});

test("音声だけの配置と素材の無いクリップでも変換できる", () => {
  const line = (id: string) => ({
    project: { clips: [{ ...clip, take: id }], visual: { ...visual } },
  });
  const next = migrate({
    takes: [{ ...take, audioOnly: true }],
    lines: [line("a"), line("missing")],
  })!;
  expect(next.lines.map((l: any) => l.project.frame)).toEqual([null, null]);
});

test("新しい形式は開かない", () => {
  expect(migrate({ version: VERSION + 1, takes: [], lines: [] })).toBeNull();
});
