export type Value = string | boolean | number;
export type Param = { key: string; label: string; reload?: boolean } & (
  | { type: "bool"; value: boolean }
  | { type: "number"; value: number; min: number; max: number; step: number }
  | { type: "color"; value: string }
  | { type: "select"; value: string; options: [string, string][] }
);
export type Tap = { context: AudioContext; output: AudioNode };
declare global {
  interface Window {
    __adParams?: { params: Param[]; set: (key: string, v: Value) => void };
    __adAudio?: Tap;
    __tap?: Tap;
  }
}
export function adMode(
  params: Param[],
  set: (key: string, v: Value) => void,
  audio?: Tap,
) {
  const q = new URLSearchParams(location.search);
  if (!q.has("admode")) return;
  for (const p of params) {
    const raw = q.get(p.key);
    if (raw === null) continue;
    switch (p.type) {
      case "bool":
        p.value = raw === "1";
        break;
      case "number":
        if (Number.isFinite(+raw))
          p.value = Math.max(p.min, Math.min(p.max, +raw));
        break;
      case "select":
        if (p.options.some(([v]) => v === raw)) p.value = raw;
        break;
      case "color":
        if (/^#[0-9a-f]{6}$/i.test(raw)) p.value = raw;
    }
    set(p.key, p.value);
  }
  window.__adParams = { params, set };
  window.__adAudio = audio;
}
