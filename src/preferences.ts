import { syncInputTheme } from "./inputTheme";
export type Preferences = {
  theme: "steel" | "copper";
  language: "ja" | "en";
};
export const defaults: Preferences = { theme: "steel", language: "ja" };
export let preferences = defaults;

export function applyPreferences(value: Preferences) {
  preferences = value;
  document.documentElement.dataset.theme = value.theme;
  document.documentElement.lang = value.language;
  syncInputTheme();
}

export function translate(ja: string, en: string) {
  return preferences.language === "en" ? en : ja;
}
