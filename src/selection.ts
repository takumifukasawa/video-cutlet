import { change, copyClip, project, render, ui, uid } from "./model";

const primary = () => ui.clip || ui.selected;
/** まとめて選んでいるものの ID。1 つだけのときは空。 */
export function group() {
  const { clips, visual } = project(),
    alive = ui.group.filter((id) =>
      [...clips, ...visual.items].some((o) => o.id === id),
    );
  return alive.length > 1 && alive.includes(primary()) ? alive : [];
}
export const isChosen = (id: string) =>
  id === primary() || group().includes(id);

function focus(id: string) {
  const isClip = project().clips.some((c) => c.id === id);
  ui.clip = isClip ? id : "";
  if (!isClip) ui.selected = id;
  ui.cue = "";
}
/** 1 つだけ選ぶ。 */
export function selectOnly(id: string) {
  ui.group = [];
  focus(id);
  render();
}
/** 選択に足す。選んであるものは外す。 */
export function toggleChosen(id: string) {
  const { clips, visual } = project(),
    now = group(),
    before = now.length
      ? now
      : [...clips, ...visual.items].some((o) => o.id === primary())
        ? [primary()]
        : [],
    next = before.includes(id)
      ? before.filter((other) => other !== id)
      : [...before, id];
  ui.playing = false;
  ui.group = next;
  focus(next.at(-1) ?? "");
  render();
}
/** ⌘（Windows では Ctrl）を押したクリックで選択に足す。 */
export const adds = (e: { metaKey: boolean; ctrlKey: boolean }) =>
  e.metaKey || e.ctrlKey;

/** まとめて選んだものを消す、または複製する。ロックしたクリップは変えない。 */
export function editGroup(remove: boolean) {
  const p = project(),
    ids = group(),
    added: string[] = [];
  const edit = <T extends { id: string; locked?: boolean }>(
    list: T[],
    copy: (o: T, id: string) => T,
  ) =>
    list.flatMap((o) => {
      if (!ids.includes(o.id) || o.locked) return [o];
      if (remove) return [];
      const next = copy(o, uid());
      added.push(next.id);
      return [next, o];
    });
  change(() => {
    p.clips = edit(p.clips, (c, id) => copyClip(c, { id }));
    p.visual.items = edit(p.visual.items, (i, id) => ({
      ...structuredClone(i),
      id,
    }));
    ui.playing = false;
    ui.group = added;
    focus(added.at(-1) ?? "");
  });
}
