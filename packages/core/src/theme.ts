import type { CrtEffectConfig, DosConfig, DosConfigResolved, DosTheme, LegacyConfig, MouseConfig, ScreenConfig } from "./types";

export const defaultTheme: DosTheme = {
  name: "dos-green",
  background: "#000000",
  foreground: "#d9ffd9",
  primary: "#00ff66",
  accent: "#36a3ff",
  success: "#00ff66",
  warning: "#ffd166",
  danger: "#ff5c5c",
  muted: "#6f8f6f",
  border: "#00cc55",
  input: "#0b1f0b",
  selectionForeground: "#000000",
  selectionBackground: "#00ff66",
  tableHeader: "#092409",
  statusBackground: "#003b16",
  statusForeground: "#d9ffd9"
};

export const defaultScreenConfig: ScreenConfig = {
  width: 80,
  height: 25,
  minWidth: 40,
  minHeight: 16,
  cjk: true,
  boxStyle: "single"
};

export const defaultLegacyConfig: LegacyConfig = {
  ie11: true,
  polyfills: true,
  es5: true
};

export const defaultCrtEffectConfig: CrtEffectConfig = {
  enabled: false,
  curvature: 0.18,
  edgeRefraction: 0.22,
  edgeRefractionWidth: 0.07,
  flicker: 0.08,
  jitter: 0.35,
  noise: 0.08,
  scanlines: true,
  vignette: 0.35,
  refreshRateMs: 90
};

export const defaultMouseConfig: MouseConfig = {
  enabled: true,
  hideSystemCursor: true,
  hoverSelection: true,
  click: true
};

export function mergeTheme(base: DosTheme, override?: Partial<DosTheme>): DosTheme {
  return Object.assign({}, base, override || {});
}

export function resolveConfig(config?: DosConfig, appTheme?: Partial<DosTheme>): DosConfigResolved {
  var mergedTheme = mergeTheme(mergeTheme(defaultTheme, appTheme), config && config.theme);
  return {
    theme: mergedTheme,
    screen: Object.assign({}, defaultScreenConfig, (config && config.screen) || {}),
    targets: Object.assign({}, (config && config.targets) || {}),
    keymap: Object.assign({}, (config && config.keymap) || {}),
    crt: Object.assign({}, defaultCrtEffectConfig, (config && config.crt) || {}),
    mouse: Object.assign({}, defaultMouseConfig, (config && config.mouse) || {}),
    legacy: Object.assign({}, defaultLegacyConfig, (config && config.legacy) || {})
  };
}

export function defineConfig(config: DosConfig): DosConfig {
  return config;
}

export function normalizeColor(theme: DosTheme, value?: string, fallback?: string): string {
  if (!value) {
    return fallback || theme.foreground;
  }
  if (Object.prototype.hasOwnProperty.call(theme, value)) {
    return String((theme as unknown as Record<string, string>)[value]);
  }
  return value;
}
