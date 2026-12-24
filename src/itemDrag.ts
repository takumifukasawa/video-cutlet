import { change, clamp, type Item } from "./model";
import { trackDrag } from "./shiftDrag";
import { noLines, screenLines, snapMove, type Lines } from "./transformSnap";

type Box = { id: string; x: number; y: number; w: number; h: number };
/** 配置モードで文字と画像を動かす。Shift で画面と他の文字・画像の端と中央に合わせる。 */
export function dragItem(
  el: HTMLElement,
  e: { pointerId: number; clientX: number; clientY: number },
  item: Item,
  boxes: Box[],
  [w, h]: [number, number],
  scale: number,
  guide: (lines: Lines) => void,
) {
  const { x, y } = item,
    controller = new AbortController(),
    { signal } = controller;
  const lines = screenLines([w * scale, h * scale]);
  let half: [number, number] = [0, 0];
  for (const b of boxes) {
    if (b.id === item.id) half = [(b.w * scale) / 2, (b.h * scale) / 2];
    else {
      lines.x.push(...[b.x, b.x + b.w / 2, b.x + b.w].map((v) => v * scale));
      lines.y.push(...[b.y, b.y + b.h / 2, b.y + b.h].map((v) => v * scale));
    }
  }
  el.setPointerCapture(e.pointerId);
  trackDrag(
    el,
    e,
    (dx, dy, shift) => {
      let center: [number, number] = [x * w * scale + dx, y * h * scale + dy],
        guides = noLines;
      if (shift) ({ center, guides } = snapMove(center, half, lines));
      guide(guides);
      change(() => {
        item.x = clamp(center[0] / scale / w);
        item.y = clamp(center[1] / scale / h);
      }, "drag");
    },
    signal,
  );
  el.addEventListener(
    "lostpointercapture",
    () => {
      controller.abort();
      guide(noLines);
    },
    { signal },
  );
}
