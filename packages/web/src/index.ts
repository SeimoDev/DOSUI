import {
  createRuntime,
  eventToSequence,
  type DosApp,
  type DosConfig,
  type DosKeyEvent,
  type RenderFrame,
  type RuntimeOptions,
  type ScreenSegment
} from "@dosui/core";
import { createDefaultWidgets } from "@dosui/widgets";

export interface WebRendererOptions extends RuntimeOptions {
  root?: string | HTMLElement;
  config?: DosConfig;
  termux?: boolean;
  autoResize?: boolean;
  touchControls?: boolean;
}

export class WebRenderer {
  readonly runtime: ReturnType<typeof createRuntime>;
  private root: HTMLElement;
  private pre: HTMLPreElement;
  private options: WebRendererOptions;
  private disposed = false;
  private onKeyDownRef: (event: KeyboardEvent) => void;
  private onResizeRef: () => void;
  private touchBar?: HTMLDivElement;

  constructor(app: DosApp, options?: WebRendererOptions) {
    this.options = options || {};
    this.root = resolveRoot(this.options.root);
    this.pre = document.createElement("pre");
    this.runtime = createRuntime(app, Object.assign({}, this.options, { widgets: createDefaultWidgets }));
    this.onKeyDownRef = this.onKeyDown.bind(this);
    this.onResizeRef = this.resizeToRoot.bind(this);
    applyRootStyle(this.root);
    applyPreStyle(this.pre);
    this.root.innerHTML = "";
    this.root.appendChild(this.pre);
  }

  start(): Promise<WebRenderer> {
    var renderer = this;
    document.addEventListener("keydown", this.onKeyDownRef, false);
    if (this.options.autoResize !== false) {
      window.addEventListener("resize", this.onResizeRef, false);
      this.resizeToRoot();
    }
    if (this.options.touchControls || this.options.termux || isTermuxBrowserLike()) {
      this.installTouchControls();
    }
    return this.render().then(function () {
      return renderer;
    });
  }

  stop(): void {
    this.disposed = true;
    document.removeEventListener("keydown", this.onKeyDownRef, false);
    window.removeEventListener("resize", this.onResizeRef, false);
    if (this.touchBar && this.touchBar.parentNode) {
      this.touchBar.parentNode.removeChild(this.touchBar);
    }
  }

  render(): Promise<RenderFrame> {
    var renderer = this;
    return this.runtime.render().then(function (frame) {
      if (!renderer.disposed) {
        renderer.pre.innerHTML = renderFrameToHtml(frame);
        renderer.pre.style.backgroundColor = frame.theme.background;
        renderer.pre.style.color = frame.theme.foreground;
      }
      return frame;
    });
  }

  private onKeyDown(event: KeyboardEvent): void {
    var renderer = this;
    var dosEvent = domToDosKeyEvent(event);
    var sequence = eventToSequence(dosEvent);
    if (isNavigationKey(sequence)) {
      event.preventDefault();
    }
    this.runtime.dispatchKey(dosEvent).then(function (handled) {
      if (handled) {
        event.preventDefault();
        renderer.render();
      }
    });
  }

  private resizeToRoot(): void {
    var width = this.root.clientWidth || window.innerWidth || 800;
    var height = this.root.clientHeight || window.innerHeight || 400;
    var mobile = width < 520 || this.options.termux || isTermuxBrowserLike();
    var fontSize = mobile ? 12 : 15;
    var lineHeight = Math.round(fontSize * 1.28);
    var charWidth = Math.max(7, Math.round(fontSize * 0.62));
    this.pre.style.fontSize = fontSize + "px";
    this.pre.style.lineHeight = lineHeight + "px";
    var cols = Math.max(40, Math.floor(width / charWidth));
    var rows = Math.max(16, Math.floor((height - (mobile ? 48 : 0)) / lineHeight));
    this.runtime.setSize(cols, rows);
    this.render();
  }

  private installTouchControls(): void {
    if (this.touchBar) {
      return;
    }
    var bar = document.createElement("div");
    bar.setAttribute("aria-label", "DOSUI touch controls");
    bar.style.position = "fixed";
    bar.style.left = "0";
    bar.style.right = "0";
    bar.style.bottom = "0";
    bar.style.height = "44px";
    bar.style.backgroundColor = "#000000";
    bar.style.borderTop = "1px solid #00cc55";
    bar.style.textAlign = "center";
    bar.style.zIndex = "2147483647";
    var buttons = [
      ["left", "LT"],
      ["down", "DN"],
      ["up", "UP"],
      ["right", "RT"],
      ["enter", "OK"],
      ["esc", "ESC"]
    ];
    for (var i = 0; i < buttons.length; i += 1) {
      bar.appendChild(this.touchButton(buttons[i][1], buttons[i][0]));
    }
    document.body.appendChild(bar);
    this.touchBar = bar;
  }

  private touchButton(label: string, key: string): HTMLButtonElement {
    var renderer = this;
    var button = document.createElement("button");
    button.type = "button";
    button.innerHTML = label;
    button.style.margin = "6px 3px";
    button.style.padding = "6px 9px";
    button.style.border = "1px solid #00cc55";
    button.style.backgroundColor = "#001a08";
    button.style.color = "#d9ffd9";
    button.style.fontFamily = "Consolas, 'Courier New', monospace";
    button.onclick = function () {
      renderer.runtime.dispatchKey(key).then(function () {
        renderer.render();
      });
    };
    return button;
  }
}

export function runWeb(app: DosApp, options?: WebRendererOptions): Promise<WebRenderer> {
  return new WebRenderer(app, options).start();
}

export function createWebRenderer(app: DosApp, options?: WebRendererOptions): WebRenderer {
  return new WebRenderer(app, options);
}

export function renderFrameToHtml(frame: RenderFrame): string {
  var lines: string[] = [];
  for (var y = 0; y < frame.buffer.height; y += 1) {
    var segments = frame.buffer.segmentsForLine(y);
    var html = "";
    for (var i = 0; i < segments.length; i += 1) {
      html += segmentToHtml(segments[i]);
    }
    lines.push(html);
  }
  return lines.join("<br>");
}

export function domToDosKeyEvent(event: KeyboardEvent): DosKeyEvent {
  return {
    name: event.key,
    key: event.key,
    ctrl: event.ctrlKey,
    alt: event.altKey,
    shift: event.shiftKey,
    meta: event.metaKey,
    raw: event
  };
}

export function isTermuxBrowserLike(userAgent?: string): boolean {
  var ua = userAgent || (typeof navigator !== "undefined" ? navigator.userAgent : "");
  return /Android/i.test(ua) && (/Termux/i.test(ua) || /Mobile/i.test(ua));
}

function segmentToHtml(segment: ScreenSegment): string {
  var fg = segment.style.inverse ? segment.style.bg : segment.style.fg;
  var bg = segment.style.inverse ? segment.style.fg : segment.style.bg;
  var style =
    "color:" +
    escapeCss(fg || "#d9ffd9") +
    ";background-color:" +
    escapeCss(bg || "#000000") +
    ";" +
    (segment.style.bold ? "font-weight:bold;" : "") +
    (segment.style.underline ? "text-decoration:underline;" : "");
  return '<span style="' + style + '">' + escapeHtml(segment.text) + "</span>";
}

function resolveRoot(root?: string | HTMLElement): HTMLElement {
  if (typeof root === "string") {
    var found = document.querySelector(root);
    if (!found) {
      throw new Error("DOSUI root element '" + root + "' was not found.");
    }
    return found as HTMLElement;
  }
  if (root) {
    return root;
  }
  var existing = document.getElementById("app") || document.body;
  return existing as HTMLElement;
}

function applyRootStyle(root: HTMLElement): void {
  root.style.margin = "0";
  root.style.padding = "0";
  root.style.backgroundColor = "#000000";
  root.style.color = "#d9ffd9";
  root.style.overflow = "hidden";
  root.style.minHeight = "100vh";
}

function applyPreStyle(pre: HTMLPreElement): void {
  pre.style.margin = "0";
  pre.style.padding = "0";
  pre.style.whiteSpace = "pre";
  pre.style.fontFamily = "Consolas, 'Lucida Console', 'Courier New', monospace";
  pre.style.letterSpacing = "0";
  pre.style.fontVariantLigatures = "none";
  pre.style.userSelect = "none";
}

function isNavigationKey(sequence: string): boolean {
  return /^(up|down|left|right|enter|esc|tab|space)$/.test(sequence);
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeCss(value: string): string {
  return String(value).replace(/[;"<>]/g, "");
}

