export type PanelId = "library" | "preview" | "inspector" | "tracks";
type Axis = "x" | "y";
export type Tree =
  PanelId | { axis: Axis; ratio: number; first: Tree; second: Tree };
export type Layouts = {
  tree: Tree;
  selected: string;
  saved: { id: string; name: string; tree: Tree }[];
};
export function standard(edit: boolean): Tree {
  const left: Tree = edit
    ? {
        axis: "y",
        ratio: 0.67,
        first: { axis: "x", ratio: 0.21, first: "library", second: "preview" },
        second: "tracks",
      }
    : "preview";
  return { axis: "x", ratio: 0.77, first: left, second: "inspector" };
}
export function initialLayouts(edit: boolean): Layouts {
  return { tree: standard(edit), selected: "", saved: [] };
}

export type Rect = { left: number; top: number; width: number; height: number };
export type Edge = "left" | "right" | "top" | "bottom" | "center";
export type Divider = {
  rect: Rect;
  axis: Axis;
  path: string;
  span: number;
  offset: number;
  min: number;
  max: number;
};
const gap = 6;
const minimum = {
  library: { x: 208, y: 138 },
  preview: { x: 306, y: 235 },
  inspector: { x: 318, y: 170 },
  tracks: { x: 415, y: 246 },
};
export function extent(t: Tree, a: Axis): number {
  if (typeof t === "string") return minimum[t][a];
  const l = extent(t.first, a),
    r = extent(t.second, a);
  return t.axis === a ? l + r + gap : Math.max(l, r);
}
export function arrange(tree: Tree, width: number, height: number) {
  const panels: Partial<Record<PanelId, Rect>> = {},
    dividers: Divider[] = [];
  const bounds = {
    left: 0,
    top: 0,
    width: Math.max(width, extent(tree, "x")),
    height: Math.max(height, extent(tree, "y")),
  };
  function visit(t: Tree, rect: Rect, path: string) {
    if (typeof t === "string") {
      panels[t] = rect;
      return;
    }
    const { axis, first, second } = t;
    const size = axis === "x" ? "width" : "height",
      start = axis === "x" ? "left" : "top";
    const span = rect[size] - gap,
      min = extent(first, axis),
      max = span - extent(second, axis);
    const offset = Math.max(min, Math.min(max, Math.round(span * t.ratio)));
    dividers.push({
      path,
      axis,
      span,
      offset,
      min,
      max,
      rect: { ...rect, [start]: rect[start] + offset, [size]: gap },
    });
    visit(first, { ...rect, [size]: offset }, path + "0");
    visit(
      second,
      { ...rect, [start]: rect[start] + offset + gap, [size]: span - offset },
      path + "1",
    );
  }
  visit(tree, bounds, "");
  return { panels, dividers, bounds };
}
export function resize(tree: Tree, d: Divider, delta: number) {
  const copy = structuredClone(tree);
  let node = copy;
  for (const step of d.path)
    if (typeof node !== "string")
      node = step === "0" ? node.first : node.second;
  if (typeof node !== "string")
    node.ratio = Math.max(d.min, Math.min(d.max, d.offset + delta)) / d.span;
  return copy;
}
function without(t: Tree, id: PanelId): Tree | null {
  if (typeof t === "string") return t === id ? null : t;
  const first = without(t.first, id),
    second = without(t.second, id);
  return first && second ? { ...t, first, second } : (first ?? second);
}
export function dock(tree: Tree, from: PanelId, to: PanelId, edge: Edge): Tree {
  function insert(t: Tree): Tree {
    if (typeof t !== "string")
      return { ...t, first: insert(t.first), second: insert(t.second) };
    if (edge === "center") return t === from ? to : t === to ? from : t;
    if (t !== to) return t;
    const before = edge === "left" || edge === "top";
    return {
      axis: edge === "left" || edge === "right" ? "x" : "y",
      ratio: before ? 0.4 : 0.6,
      first: before ? from : to,
      second: before ? to : from,
    };
  }
  return insert(edge === "center" ? tree : without(tree, from)!);
}
