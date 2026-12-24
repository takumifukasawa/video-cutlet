import { translate, type Preferences } from "./preferences";
export const base = "/__studio/";
let data = "";
export function useData(project: string) {
  data = base + "projects/" + encodeURIComponent(project) + "/data/";
}
export const file = (id: string) => data + id;
export function fail(message: string): never {
  const p = document.createElement("p"),
    a = document.createElement("a");
  p.className = "fatal";
  p.setAttribute("role", "alert");
  p.textContent = message + " ";
  a.href = base + "projects.html";
  a.textContent = translate("プロジェクト一覧を開く", "Open project list");
  p.append(a);
  document.getElementById("root")!.replaceChildren(p);
  throw Error(message);
}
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
  if (r.status === 409)
    throw Error(
      translate(
        "新しい形式で保存済みのため上書きしませんでした。ページを再読み込みしてください",
        "Not saved: the project uses a newer format. Reload the page",
      ),
    );
  if (r.status === 507)
    throw Error(
      translate(
        "ディスクの空き容量が足りないため保存できませんでした",
        "Not saved: the disk is full",
      ),
    );
  if (!r.ok) throw Error(translate("保存失敗 ", "Save failed ") + r.status);
}
export async function load(): Promise<unknown> {
  const r = await fetch(file("project.json"));
  if (r.status === 404) return null;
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
