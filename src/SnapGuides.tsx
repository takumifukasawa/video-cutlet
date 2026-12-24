import type { Lines } from "./transformSnap";

/** スナップで合った位置を画面いっぱいの線で示す。 */
export function SnapGuides({ lines }: { lines: Lines }) {
  return (
    <div className="snap-guides" aria-hidden="true">
      {lines.x.map((left) => (
        <i key={"x" + left} className="vertical" style={{ left }} />
      ))}
      {lines.y.map((top) => (
        <i key={"y" + top} className="horizontal" style={{ top }} />
      ))}
    </div>
  );
}
