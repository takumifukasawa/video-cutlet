/** 図形の種類と大きさ。寸法は文字と同じく、画面の短い辺を 1600 としたときの px。 */
export type Shape = {
  kind: "rect" | "ellipse";
  w: number;
  h: number;
  round: number;
  alpha: number;
};
export const newShape = (): Shape => ({
  kind: "rect",
  w: 600,
  h: 300,
  round: 0,
  alpha: 1,
});
/** 中心を原点として描く。u は寸法を画面の px に直す倍率。 */
export function drawShape(
  g: CanvasRenderingContext2D,
  s: Shape,
  {
    fill,
    stroke,
    strokeWidth,
  }: Record<"fill" | "stroke", string> & {
    strokeWidth: number;
  },
  u: number,
) {
  const w = s.w * u,
    h = s.h * u,
    path = new Path2D();
  if (s.kind === "ellipse") path.ellipse(0, 0, w / 2, h / 2, 0, 0, 7);
  else path.roundRect(-w / 2, -h / 2, w, h, s.round * u);
  g.globalAlpha = s.alpha;
  g.fillStyle = fill;
  g.fill(path);
  g.shadowColor = "transparent";
  if (strokeWidth) {
    g.lineWidth = strokeWidth * u;
    g.strokeStyle = stroke;
    g.stroke(path);
  }
  g.globalAlpha = 1;
}
