import { defineConfig } from "@dosui/core";

export default defineConfig({
  theme: {
    name: "operations-green",
    primary: "#00ff66",
    accent: "#36a3ff",
    success: "#00ff66",
    warning: "#ffd166",
    danger: "#ff5c5c",
    muted: "#6f8f6f"
  },
  screen: {
    width: 96,
    height: 30,
    minWidth: 48,
    minHeight: 18,
    boxStyle: "single",
    cjk: true
  },
  targets: {
    web: {
      root: "#app",
      termux: true,
      legacy: true
    }
  },
  keymap: {
    save: "ctrl+s",
    edit: "f2",
    back: "esc"
  },
  legacy: {
    ie11: true,
    polyfills: true,
    es5: true
  }
});

