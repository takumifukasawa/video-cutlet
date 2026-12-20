// A timeline has its own edits. Shared changes (like a take name) and panel
// layouts also participate in chronological order when their scope is visible.
type Entry = {
  scope: string;
  key: string;
  time: number;
  restore: () => void;
  reapply: () => void;
};
const past: Entry[] = [],
  future: Entry[] = [];
let group: Entry | undefined;
let drag: { past: Entry[]; future: Entry[] } | undefined;
export const dragHistory = {
  onDragStart() {
    endGroup();
    drag = { past: past.slice(), future: future.slice() };
  },
  onDragEnd(reason: "cancel" | "commit" | "lost") {
    // NumberField has restored its initial value on Escape. Keep the redo stack too.
    if (drag && reason === "cancel") {
      past.splice(0, past.length, ...drag.past);
      future.splice(0, future.length, ...drag.future);
    }
    drag = undefined;
    endGroup();
  },
};
export function endGroup() {
  if (!drag) group = undefined;
}
export function remember(
  scope: string,
  key: string,
  restore: () => void,
  reapply: () => void,
) {
  const time = performance.now();
  if (
    key &&
    group &&
    group.scope === scope &&
    group.key === key &&
    (drag || time - group.time < 400)
  ) {
    group.reapply = reapply;
    group.time = time;
  } else {
    group = { scope, key, time, restore, reapply };
    past.push(group);
    if (past.length > 200) past.shift();
  }
  future.length = 0;
}
function index(stack: Entry[], scopes: string[]) {
  for (let n = stack.length - 1; n >= 0; n--)
    if (scopes.includes(stack[n].scope)) return n;
  return -1;
}
export function available(redo: boolean, scopes: string[]) {
  return index(redo ? future : past, scopes) >= 0;
}
export function step(redo: boolean, scopes: string[]) {
  if (drag) return false;
  const src = redo ? future : past,
    dst = redo ? past : future;
  const n = index(src, scopes);
  if (n < 0) return false;
  endGroup();
  const [entry] = src.splice(n, 1);
  if (redo) entry.reapply();
  else entry.restore();
  dst.push(entry);
  return true;
}
export function clearHistory() {
  drag = undefined;
  endGroup();
  past.length = 0;
  future.length = 0;
}
