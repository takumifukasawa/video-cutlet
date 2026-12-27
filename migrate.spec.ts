import { test, expect } from "@playwright/test";
import { migrate, VERSION } from "./src/migrate";

const take = { id: "a", name: "A", width: 1600, height: 2000, duration: 10 };
const visual = {
  game: [0, 0, 1, 1],
  bg: "#101418",
  items: [{ id: "t", text: "文字" }],
};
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
  expect(p.visual).toEqual({
    ...visual,
    zoom: 1,
    rotation: 0,
    items: [{ ...visual.items[0], row: "t" }],
  });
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
        project: {
          ...project,
          tracks: ["t", "1"],
          visual: {
            ...project.visual,
            items: [{ ...project.visual.items[0], row: "t" }],
          },
          clips: [{ ...project.clips[0], row: "1", transform }],
        },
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

test("寸法を短い辺が 1600 の画面での値に直し、見た目の大きさを保つ", () => {
  const line = (frame: number[] | null) => ({
    project: {
      clips: [],
      frame,
      visual: {
        ...visual,
        radius: 54,
        hand: { size: 220, dx: 0.5 },
        items: [
          { id: "i", text: "文字", size: 108, strokeWidth: 0, width: 0.5 },
        ],
      },
    },
  });
  const old = {
    version: 2,
    settings: { aspect: "9:16" },
    takes: [],
    lines: [line([1600, 2000]), line([1920, 1080]), line(null)],
  };
  const [same, wide, empty] = migrate(old)!.lines.map((l: any) => l.project);
  const { visual: v } = old.lines[0].project;
  expect(same).toEqual({
    ...old.lines[0].project,
    tracks: ["i"],
    visual: { ...v, items: [{ ...v.items[0], row: "i" }] },
  });
  // 1080 / 1600 を掛けると元の px に戻る。
  expect(wide.visual).toMatchObject({
    radius: 80,
    hand: { size: 325.93, dx: 0.5 },
    items: [{ text: "文字", size: 160, strokeWidth: 0, width: 0.5 }],
  });
  // 映像を置く前は、録画の比率の設定が画面サイズになる。
  expect(empty.visual).toEqual(wide.visual);
});

test("図形に傾きとマスの大きさを補い、文字は変えない", () => {
  const text = { text: "文字", size: 100 },
    shape = { kind: "ellipse", w: 600, h: 300, round: 0, alpha: 1 };
  const next = migrate({
    version: 3,
    settings: { aspect: "4:5" },
    takes: [],
    lines: [
      {
        project: {
          clips: [],
          visual: { ...visual, items: [text, { text: "", shape }] },
        },
      },
    ],
  })!;
  expect(next.lines[0].project.visual.items).toEqual([
    text,
    { text: "", shape: { ...shape, angle: 0, block: 48 } },
  ]);
});

test("新しい形式は開かない", () => {
  expect(migrate({ version: VERSION + 1, takes: [], lines: [] })).toBeNull();
});

test("1 つずつの行を、それまでの重なり順で作る", () => {
  const project = {
    clips: [
      { ...clip, id: "front" },
      { ...clip, id: "back" },
    ],
    visual: { ...visual, items: [{ id: "low" }, { id: "high" }] },
  };
  const next = migrate({ version: 4, takes: [], lines: [{ project }] })!;
  const p = next.lines[0].project;
  expect(p.tracks).toEqual(["high", "low", "front", "back"]);
  expect(p.clips.map((c: { row: string }) => c.row)).toEqual(["front", "back"]);
  expect(p.visual.items.map((i: { row: string }) => i.row)).toEqual([
    "low",
    "high",
  ]);
});
