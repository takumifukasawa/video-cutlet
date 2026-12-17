import { translate, type Preferences } from "./preferences";
export const base = "/__studio/";
export const file = (id: string) => base + "data/" + id;
export async function read<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw Error(url + " " + r.status);
  return r.json();
}
export async function save(path: string, data?: string | Blob) {
  const r = await fetch(file(path), {
    method: data === undefined ? "DELETE" : "PUT",
    body: data,
  });
  if (!r.ok) throw Error(translate("保存失敗 ", "Save failed ") + r.status);
}
export async function load<T>(initial: T): Promise<T> {
  const r = await fetch(file("project.json"));
  if (r.status === 404) return initial;
  if (!r.ok) throw Error(translate("読み込み失敗", "Could not load project"));
  return r.json();
}

export async function savePreferences(value: Preferences) {
  const response = await fetch(base + "preferences", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
  if (!response.ok) throw Error(String(response.status));
}
