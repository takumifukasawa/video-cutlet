/**
 * ドラッグ中の移動量と Shift の状態を渡す。ポインターを止めたまま Shift を押したり離したりしても呼ぶ。
 * signal で終わらせる。
 */
export function trackDrag(
  el: HTMLElement,
  start: { pointerId: number; clientX: number; clientY: number },
  move: (dx: number, dy: number, shift: boolean) => void,
  signal: AbortSignal,
) {
  let last: [number, number] | undefined;
  el.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== start.pointerId) return;
      last = [e.clientX - start.clientX, e.clientY - start.clientY];
      move(...last, e.shiftKey);
    },
    { signal },
  );
  for (const type of ["keydown", "keyup"] as const)
    window.addEventListener(
      type,
      (e) => {
        if (e.key === "Shift" && !e.repeat && last)
          move(...last, type === "keydown");
      },
      { signal },
    );
}
