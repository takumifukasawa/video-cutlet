import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { visibleRange, type Range } from "./timelineScale";

/** 表示幅かスクロール位置が変わったときに update を呼ぶ。戻り値で止める。 */
function watch(el: HTMLElement, update: () => void) {
  update();
  const observer = new ResizeObserver(update);
  observer.observe(el);
  el.addEventListener("scroll", update, { passive: true });
  return () => {
    observer.disconnect();
    el.removeEventListener("scroll", update);
  };
}
/**
 * ref を付けた要素を含む .scroll のうち、見えている範囲。gutter は左に固定した見出しの幅。
 * 範囲の外を描かずに済むよう、描画の前に求める。
 */
export function useVisibleRange<T extends Element>(gutter: number) {
  const ref = useRef<T>(null),
    [range, set] = useState<Range>({ from: 0, to: 0 });
  useLayoutEffect(() => {
    const el = ref.current!.closest<HTMLElement>(".scroll")!;
    return watch(el, () => {
      const next = visibleRange(el.scrollLeft, el.clientWidth - gutter);
      set((old) => (old.from === next.from && old.to === next.to ? old : next));
    });
  }, [gutter]);
  return [ref, range] as const;
}
/** 見出しを除いた表示幅。scroll は呼び出し側より後に置かれるため、描画の後に測る。 */
export function useViewWidth(
  scroll: RefObject<HTMLElement | null>,
  gutter: number,
) {
  const [width, set] = useState(0);
  useEffect(() => {
    const el = scroll.current!;
    return watch(el, () => set(Math.max(0, el.clientWidth - gutter)));
  }, [gutter]);
  return width;
}
