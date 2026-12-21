// Timeline times are in seconds, but the pointer tolerance stays constant on screen.
export function snapAt(
  at: number,
  duration: number,
  edges: number[],
  zoom: number,
) {
  let nearest = at,
    distance = 8 / zoom;
  for (const edge of edges) {
    for (const candidate of [edge, edge - duration]) {
      const delta = Math.abs(candidate - at);
      if (candidate >= 0 && delta <= distance) {
        nearest = candidate;
        distance = delta;
      }
    }
  }
  return nearest;
}
