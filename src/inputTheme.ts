import { createTheme, themeToCssVars } from "vernia-ui";
import "vernia-ui/styles.css";

export function syncInputTheme() {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const token = (key: string) => css.getPropertyValue("--" + key).trim();
  const theme = createTheme({
    accent: token("accent"),
    greys: {
      panel: token("panel"),
      input: token("field"),
      control: token("raised"),
      border: token("line"),
      inputHover: token("raised"),
      controlHover: token("line"),
    },
    text: { primary: token("ink"), muted: token("muted") },
    status: { error: token("error") },
    font: {
      family: getComputedStyle(document.documentElement).fontFamily,
      size: parseFloat(token("text-body")),
    },
    controlHeight: parseFloat(token("control-height")),
    radius: parseFloat(token("radius-control")),
  });
  for (const [name, value] of Object.entries(themeToCssVars(theme)))
    root.style.setProperty(name, value);
}
