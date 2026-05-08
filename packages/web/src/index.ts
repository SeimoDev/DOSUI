import {
  createRuntime,
  eventToSequence,
  type CrtEffectConfig,
  type DosApp,
  type DosConfig,
  type DosKeyEvent,
  type MouseConfig,
  type PixelMergeConfig,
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
  pixelMerge?: boolean | Partial<PixelMergeConfig>;
}

export interface PixelMergeViewport {
  active: boolean;
  width: number;
  height: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  targetHeight: number;
}

export class WebRenderer {
  readonly runtime: ReturnType<typeof createRuntime>;
  private root: HTMLElement;
  private shell: HTMLDivElement;
  private surface: HTMLDivElement;
  private pre: HTMLPreElement;
  private warpSvg: SVGSVGElement;
  private warpFilter: SVGFilterElement;
  private warpImage: SVGElement;
  private warpDisplacement: SVGElement;
  private warpFilterId: string;
  private glassLayer: HTMLDivElement;
  private overlay: HTMLDivElement;
  private mouseCursor: HTMLDivElement;
  private options: WebRendererOptions;
  private disposed = false;
  private lastFrame?: RenderFrame;
  private mouseCell?: { x: number; y: number };
  private pixelMerge: PixelMergeViewport = {
    active: false,
    width: 0,
    height: 0,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    targetHeight: 540
  };
  private renderPending = false;
  private crtTimer?: ReturnType<typeof setInterval>;
  private onKeyDownRef: (event: KeyboardEvent) => void;
  private onResizeRef: () => void;
  private onMouseMoveRef: (event: MouseEvent) => void;
  private onMouseDownRef: (event: MouseEvent) => void;
  private onMouseLeaveRef: (event: MouseEvent) => void;
  private touchBar?: HTMLDivElement;

  constructor(app: DosApp, options?: WebRendererOptions) {
    this.options = options || {};
    this.root = resolveRoot(this.options.root);
    this.shell = document.createElement("div");
    this.surface = document.createElement("div");
    this.pre = document.createElement("pre");
    var warp = createWarpFilter();
    this.warpSvg = warp.svg;
    this.warpFilter = warp.filter;
    this.warpImage = warp.image;
    this.warpDisplacement = warp.displacement;
    this.warpFilterId = warp.id;
    this.glassLayer = document.createElement("div");
    this.overlay = document.createElement("div");
    this.mouseCursor = document.createElement("div");
    this.runtime = createRuntime(app, Object.assign({}, this.options, { widgets: createDefaultWidgets }));
    this.onKeyDownRef = this.onKeyDown.bind(this);
    this.onResizeRef = this.resizeToRoot.bind(this);
    this.onMouseMoveRef = this.onMouseMove.bind(this);
    this.onMouseDownRef = this.onMouseDown.bind(this);
    this.onMouseLeaveRef = this.onMouseLeave.bind(this);
    applyRootStyle(this.root);
    applyShellStyle(this.shell);
    applySurfaceStyle(this.surface);
    applyPreStyle(this.pre);
    applyWarpSvgStyle(this.warpSvg);
    applyGlassLayerStyle(this.glassLayer);
    applyOverlayStyle(this.overlay);
    applyMouseCursorStyle(this.mouseCursor);
    this.root.innerHTML = "";
    this.surface.appendChild(this.warpSvg);
    this.surface.appendChild(this.pre);
    this.surface.appendChild(this.glassLayer);
    this.surface.appendChild(this.overlay);
    this.surface.appendChild(this.mouseCursor);
    this.shell.appendChild(this.surface);
    this.root.appendChild(this.shell);
  }

  start(): Promise<WebRenderer> {
    var renderer = this;
    document.addEventListener("keydown", this.onKeyDownRef, false);
    this.shell.addEventListener("mousemove", this.onMouseMoveRef, false);
    this.shell.addEventListener("mousedown", this.onMouseDownRef, false);
    this.shell.addEventListener("mouseleave", this.onMouseLeaveRef, false);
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
    this.shell.removeEventListener("mousemove", this.onMouseMoveRef, false);
    this.shell.removeEventListener("mousedown", this.onMouseDownRef, false);
    this.shell.removeEventListener("mouseleave", this.onMouseLeaveRef, false);
    this.stopCrtTimer();
    if (this.touchBar && this.touchBar.parentNode) {
      this.touchBar.parentNode.removeChild(this.touchBar);
    }
  }

  render(): Promise<RenderFrame> {
    var renderer = this;
    return this.runtime.render().then(function (frame) {
      if (!renderer.disposed) {
        var html = renderFrameToHtml(frame);
        renderer.lastFrame = frame;
        renderer.pre.innerHTML = html;
        renderer.pre.style.backgroundColor = frame.theme.background;
        renderer.pre.style.color = frame.theme.foreground;
        renderer.applyMouseConfig(frame.config.mouse);
        renderer.applyCrtConfig(frame.config.crt);
        renderer.updateMouseCursor();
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
    var viewport = this.applyPixelMerge(width, height);
    var mobile = viewport.width < 520 || this.options.termux || isTermuxBrowserLike();
    var fontSize = mobile ? 12 : 15;
    var lineHeight = Math.round(fontSize * 1.28);
    var charWidth = Math.max(7, Math.round(fontSize * 0.62));
    this.pre.style.fontSize = fontSize + "px";
    this.pre.style.lineHeight = lineHeight + "px";
    var cols = Math.max(40, Math.floor(viewport.width / charWidth));
    var rows = Math.max(16, Math.floor((viewport.height - (mobile ? 48 : 0)) / lineHeight));
    this.runtime.setSize(cols, rows);
    this.render();
  }

  private applyPixelMerge(width: number, height: number): PixelMergeViewport {
    this.pixelMerge = resolvePixelMergeViewport(width, height, this.currentPixelMergeConfig());
    this.surface.style.width = Math.round(this.pixelMerge.width) + "px";
    this.surface.style.height = Math.round(this.pixelMerge.height) + "px";
    this.surface.setAttribute("data-dosui-pixel-merge", this.pixelMerge.active ? "540p" : "native");
    this.surface.setAttribute("data-dosui-target-height", String(this.pixelMerge.targetHeight));
    this.surface.style.imageRendering = this.pixelMerge.active ? "pixelated" : "auto";
    this.surface.style.setProperty("-ms-interpolation-mode", this.pixelMerge.active ? "nearest-neighbor" : "auto");
    this.applySurfaceTransform(this.lastFrame && this.lastFrame.config.crt.enabled ? this.lastFrame.config.crt : undefined);
    return this.pixelMerge;
  }

  private currentPixelMergeConfig(): boolean | Partial<PixelMergeConfig> | undefined {
    if (this.options.pixelMerge !== undefined) {
      return this.options.pixelMerge;
    }
    var optionTargets = this.options.config && this.options.config.targets;
    var optionWeb = optionTargets && optionTargets.web;
    if (optionWeb && optionWeb.pixelMerge !== undefined) {
      return optionWeb.pixelMerge;
    }
    var appConfig = this.runtime.app.config;
    var appWeb = appConfig && appConfig.targets && appConfig.targets.web;
    return appWeb && appWeb.pixelMerge;
  }

  private onMouseMove(event: MouseEvent): void {
    var renderer = this;
    var point = this.mouseToCell(event);
    if (!point) {
      return;
    }
    this.mouseCell = point;
    this.updateMouseCursor();
    this.runtime.dispatchMouse("move", point.x, point.y, event.button, event).then(function (handled) {
      if (handled || renderer.runtime.shouldReload()) {
        renderer.scheduleRender();
      }
    });
  }

  private onMouseDown(event: MouseEvent): void {
    var renderer = this;
    var point = this.mouseToCell(event);
    if (!point) {
      return;
    }
    this.mouseCell = point;
    this.updateMouseCursor();
    event.preventDefault();
    this.runtime.dispatchMouse("click", point.x, point.y, event.button, event).then(function (handled) {
      if (handled || renderer.runtime.shouldReload()) {
        renderer.scheduleRender();
      }
    });
  }

  private onMouseLeave(event: MouseEvent): void {
    var renderer = this;
    this.mouseCell = undefined;
    this.updateMouseCursor();
    this.runtime.dispatchMouse("leave", 0, 0, event.button, event).then(function (changed) {
      if (changed) {
        renderer.scheduleRender();
      }
    });
  }

  private mouseToCell(event: MouseEvent): { x: number; y: number } | undefined {
    if (!this.lastFrame || !this.lastFrame.config.mouse.enabled) {
      return undefined;
    }
    var rect = this.pre.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return undefined;
    }
    var x = Math.floor(((event.clientX - rect.left) / rect.width) * this.lastFrame.buffer.width);
    var y = Math.floor(((event.clientY - rect.top) / rect.height) * this.lastFrame.buffer.height);
    if (x < 0 || y < 0 || x >= this.lastFrame.buffer.width || y >= this.lastFrame.buffer.height) {
      return undefined;
    }
    return { x: x, y: y };
  }

  private scheduleRender(): void {
    var renderer = this;
    if (this.renderPending) {
      return;
    }
    this.renderPending = true;
    var raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb: FrameRequestCallback) {
      return window.setTimeout(cb, 16);
    };
    raf(function () {
      renderer.renderPending = false;
      renderer.render();
    });
  }

  private applyMouseConfig(config: MouseConfig): void {
    var mode = mouseCursorMode(config);
    var cursor = config.enabled && (mode === "cell" || mode === "hidden") ? "none" : "default";
    this.root.style.cursor = cursor;
    this.shell.style.cursor = cursor;
    this.surface.style.cursor = cursor;
    this.pre.style.cursor = cursor;
    if (!config.enabled || mode !== "cell") {
      this.mouseCursor.style.display = "none";
    }
  }

  private updateMouseCursor(): void {
    var frame = this.lastFrame;
    if (!frame || !frame.config.mouse.enabled || mouseCursorMode(frame.config.mouse) !== "cell" || !this.mouseCell) {
      this.mouseCursor.style.display = "none";
      return;
    }
    if (this.mouseCell.x < 0 || this.mouseCell.y < 0 || this.mouseCell.x >= frame.buffer.width || this.mouseCell.y >= frame.buffer.height) {
      this.mouseCursor.style.display = "none";
      return;
    }
    var preRect = this.pre.getBoundingClientRect();
    var surfaceRect = this.surface.getBoundingClientRect();
    if (!preRect.width || !preRect.height) {
      this.mouseCursor.style.display = "none";
      return;
    }
    var cellWidth = preRect.width / Math.max(1, frame.buffer.width);
    var cellHeight = preRect.height / Math.max(1, frame.buffer.height);
    var localCellWidth = cellWidth / Math.max(0.0001, this.pixelMerge.scale);
    var localCellHeight = cellHeight / Math.max(0.0001, this.pixelMerge.scale);
    var color = escapeCss(frame.theme.primary || frame.theme.selectionBackground || "#00ff66");
    this.mouseCursor.style.display = "block";
    this.mouseCursor.style.left = (preRect.left - surfaceRect.left) / this.pixelMerge.scale + this.mouseCell.x * localCellWidth + "px";
    this.mouseCursor.style.top = (preRect.top - surfaceRect.top) / this.pixelMerge.scale + this.mouseCell.y * localCellHeight + "px";
    this.mouseCursor.style.width = Math.max(1, localCellWidth) + "px";
    this.mouseCursor.style.height = Math.max(1, localCellHeight) + "px";
    this.mouseCursor.style.backgroundColor = color;
    this.mouseCursor.style.borderColor = color;
    this.mouseCursor.style.boxShadow =
      "0 0 " +
      Math.max(8, Math.round(localCellHeight * 0.85)) +
      "px " +
      color +
      ", inset 0 0 4px rgba(255,255,255,0.85)";
  }

  private applyCrtConfig(config: CrtEffectConfig): void {
    if (!config.enabled) {
      this.stopCrtTimer();
      this.glassLayer.style.display = "none";
      this.overlay.style.display = "none";
      this.surface.style.borderRadius = "0";
      this.surface.style.boxShadow = "none";
      this.surface.style.filter = "none";
      this.applySurfaceTransform(undefined);
      this.pre.style.filter = "none";
      this.pre.style.textShadow = "none";
      this.pre.style.transform = "none";
      this.mouseCursor.style.transform = "none";
      return;
    }
    var curvature = clamp(config.curvature, 0, 1);
    this.updateCrtWarp(config);
    this.updateCornerGlass(config);
    this.overlay.style.display = "block";
    this.overlay.style.backgroundImage =
      (config.scanlines ? "repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0px, rgba(0,0,0,0.18) 1px, rgba(255,255,255,0.03) 2px, rgba(255,255,255,0.03) 4px)," : "") +
      "radial-gradient(ellipse at center, rgba(255,255,255,0) 45%, rgba(0,0,0," +
      clamp(config.vignette, 0, 0.85) +
      ") 100%)";
    this.surface.style.borderRadius = Math.round(10 + curvature * 54 + clamp(config.edgeRefraction, 0, 1) * 18) + "px";
    this.surface.style.boxShadow =
      "inset 0 0 " +
      Math.round(22 + curvature * 70) +
      "px rgba(0,0,0,0.82), inset 0 0 10px rgba(0,255,102,0.18)";
    this.applySurfaceTransform(config);
    this.pre.style.textShadow = "0 0 5px currentColor";
    this.pre.style.transform = screenTransform(config, 0, 0);
    this.startCrtTimer(config);
  }

  private startCrtTimer(config: CrtEffectConfig): void {
    var renderer = this;
    this.stopCrtTimer();
    this.crtTimer = setInterval(function () {
      if (renderer.disposed || !renderer.lastFrame || !renderer.lastFrame.config.crt.enabled) {
        return;
      }
      var crt = renderer.lastFrame.config.crt;
      var jitter = clamp(crt.jitter, 0, 2);
      var flicker = clamp(crt.flicker, 0, 1);
      var noise = clamp(crt.noise, 0, 1);
      var x = (Math.random() - 0.5) * jitter;
      var y = (Math.random() - 0.5) * jitter;
      var brightness = 1 + (Math.random() - 0.5) * flicker;
      renderer.pre.style.transform = screenTransform(crt, x, y);
      renderer.mouseCursor.style.transform = "translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px)";
      renderer.surface.style.filter = "brightness(" + brightness.toFixed(3) + ")";
      renderer.overlay.style.opacity = String(0.55 + Math.random() * noise);
    }, Math.max(24, config.refreshRateMs));
  }

  private stopCrtTimer(): void {
    if (this.crtTimer) {
      clearInterval(this.crtTimer);
      this.crtTimer = undefined;
    }
  }

  private updateCrtWarp(config: CrtEffectConfig): void {
    var strength = clamp(config.edgeRefraction, 0, 1);
    if (strength <= 0) {
      this.pre.style.filter = "none";
      return;
    }
    var rect = this.pre.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      this.pre.style.filter = "none";
      return;
    }
    var scale = Math.max(2, Math.round(Math.min(42, Math.min(rect.width, rect.height) * (0.018 + strength * 0.055))));
    var filterX = -scale * 2;
    var filterY = -scale * 2;
    var filterWidth = Math.round(rect.width + scale * 4);
    var filterHeight = Math.round(rect.height + scale * 4);
    this.warpFilter.setAttribute("x", String(filterX));
    this.warpFilter.setAttribute("y", String(filterY));
    this.warpFilter.setAttribute("width", String(filterWidth));
    this.warpFilter.setAttribute("height", String(filterHeight));
    this.warpImage.setAttribute("x", String(filterX));
    this.warpImage.setAttribute("y", String(filterY));
    this.warpImage.setAttribute("width", String(filterWidth));
    this.warpImage.setAttribute("height", String(filterHeight));
    this.warpDisplacement.setAttribute("scale", String(scale));
    var map = createWarpMapDataUrl(strength, clamp(config.edgeRefractionWidth, 0.02, 0.2));
    this.warpImage.setAttribute("href", map);
    this.warpImage.setAttributeNS("http://www.w3.org/1999/xlink", "href", map);
    this.pre.style.filter = "url(#" + this.warpFilterId + ")";
  }

  private updateCornerGlass(config: CrtEffectConfig): void {
    var strength = clamp(config.edgeRefraction, 0, 1);
    var curvature = clamp(config.curvature, 0, 1);
    if (strength <= 0) {
      this.glassLayer.style.display = "none";
      return;
    }
    this.glassLayer.style.display = "block";
    this.glassLayer.style.backgroundImage = cornerGlassBackground(strength, clamp(config.edgeRefractionWidth, 0.02, 0.2));
    this.glassLayer.style.boxShadow = cornerGlassShadow(strength, curvature);
    this.glassLayer.style.opacity = String(0.46 + strength * 0.28);
  }

  private applySurfaceTransform(config?: CrtEffectConfig): void {
    var transform =
      "translate(" +
      this.pixelMerge.offsetX.toFixed(2) +
      "px," +
      this.pixelMerge.offsetY.toFixed(2) +
      "px) scale(" +
      this.pixelMerge.scale.toFixed(4) +
      ")";
    if (config && config.enabled) {
      transform += " perspective(900px) scale(" + (1 - clamp(config.curvature, 0, 1) * 0.018).toFixed(3) + ")";
    }
    this.surface.style.transform = transform;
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

export function resolvePixelMergeViewport(
  width: number,
  height: number,
  setting?: boolean | Partial<PixelMergeConfig>
): PixelMergeViewport {
  var config = normalizePixelMergeConfig(setting);
  var safeWidth = Math.max(1, Math.floor(width));
  var safeHeight = Math.max(1, Math.floor(height));
  var targetHeight = Math.max(240, Math.floor(config.targetHeight || 540));
  var targetWidth = Math.round(targetHeight * (16 / 9));
  if (!config.enabled || safeHeight <= targetHeight || safeWidth <= targetWidth) {
    return {
      active: false,
      width: safeWidth,
      height: safeHeight,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      targetHeight: targetHeight
    };
  }
  var aspect = safeWidth / safeHeight;
  var mergedHeight = targetHeight;
  var mergedWidth = Math.max(1, Math.round(mergedHeight * aspect));
  var scale = Math.min(safeWidth / mergedWidth, safeHeight / mergedHeight);
  var renderedWidth = mergedWidth * scale;
  var renderedHeight = mergedHeight * scale;
  return {
    active: true,
    width: mergedWidth,
    height: mergedHeight,
    scale: scale,
    offsetX: (safeWidth - renderedWidth) / 2,
    offsetY: (safeHeight - renderedHeight) / 2,
    targetHeight: targetHeight
  };
}

function normalizePixelMergeConfig(setting?: boolean | Partial<PixelMergeConfig>): PixelMergeConfig {
  if (setting === false) {
    return { enabled: false, targetHeight: 540 };
  }
  if (setting === true || !setting) {
    return { enabled: true, targetHeight: 540 };
  }
  return {
    enabled: setting.enabled !== false,
    targetHeight: typeof setting.targetHeight === "number" ? setting.targetHeight : 540
  };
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

function applyShellStyle(shell: HTMLDivElement): void {
  shell.setAttribute("data-dosui-viewport", "crt");
  shell.style.position = "relative";
  shell.style.width = "100%";
  shell.style.height = "100vh";
  shell.style.overflow = "hidden";
  shell.style.backgroundColor = "#000000";
}

function applySurfaceStyle(surface: HTMLDivElement): void {
  surface.setAttribute("data-dosui-surface", "screen");
  surface.setAttribute("data-dosui-pixel-merge", "native");
  surface.style.position = "absolute";
  surface.style.left = "0";
  surface.style.top = "0";
  surface.style.width = "100%";
  surface.style.height = "100%";
  surface.style.overflow = "hidden";
  surface.style.backgroundColor = "#000000";
  surface.style.transformOrigin = "0 0";
  surface.style.willChange = "transform";
  surface.style.imageRendering = "auto";
}

function applyPreStyle(pre: HTMLPreElement): void {
  pre.style.margin = "0";
  pre.style.padding = "0";
  pre.style.whiteSpace = "pre";
  pre.style.position = "relative";
  pre.style.zIndex = "1";
  pre.style.minWidth = "100%";
  pre.style.minHeight = "100%";
  pre.style.fontFamily = "Consolas, 'Lucida Console', 'Courier New', monospace";
  pre.style.letterSpacing = "0";
  pre.style.fontVariantLigatures = "none";
  pre.style.userSelect = "none";
  pre.style.transformOrigin = "50% 50%";
}

function createWarpFilter(): {
  svg: SVGSVGElement;
  filter: SVGFilterElement;
  image: SVGElement;
  displacement: SVGElement;
  id: string;
} {
  var ns = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(ns, "svg") as SVGSVGElement;
  var defs = document.createElementNS(ns, "defs");
  var filter = document.createElementNS(ns, "filter") as SVGFilterElement;
  var image = document.createElementNS(ns, "feImage") as SVGElement;
  var displacement = document.createElementNS(ns, "feDisplacementMap") as SVGElement;
  var id = "dosui-crt-warp-" + Math.floor(Math.random() * 1000000000);
  filter.setAttribute("id", id);
  filter.setAttribute("filterUnits", "userSpaceOnUse");
  filter.setAttribute("color-interpolation-filters", "sRGB");
  image.setAttribute("result", "warp-map");
  image.setAttribute("preserveAspectRatio", "none");
  displacement.setAttribute("in", "SourceGraphic");
  displacement.setAttribute("in2", "warp-map");
  displacement.setAttribute("xChannelSelector", "R");
  displacement.setAttribute("yChannelSelector", "G");
  filter.appendChild(image);
  filter.appendChild(displacement);
  defs.appendChild(filter);
  svg.appendChild(defs);
  return { svg: svg, filter: filter, image: image, displacement: displacement, id: id };
}

function applyWarpSvgStyle(svg: SVGSVGElement): void {
  svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";
  svg.style.width = "0";
  svg.style.height = "0";
  svg.style.left = "-9999px";
  svg.style.top = "-9999px";
  svg.style.pointerEvents = "none";
}

function applyGlassLayerStyle(layer: HTMLDivElement): void {
  layer.setAttribute("data-dosui-crt-glass", "corner-warp");
  layer.setAttribute("aria-hidden", "true");
  layer.style.display = "none";
  layer.style.position = "absolute";
  layer.style.left = "0";
  layer.style.top = "0";
  layer.style.width = "100%";
  layer.style.height = "100%";
  layer.style.zIndex = "2";
  layer.style.pointerEvents = "none";
  layer.style.overflow = "hidden";
  layer.style.transformOrigin = "50% 50%";
  layer.style.mixBlendMode = "screen";
}

function applyOverlayStyle(overlay: HTMLDivElement): void {
  overlay.style.display = "none";
  overlay.style.position = "absolute";
  overlay.style.left = "0";
  overlay.style.top = "0";
  overlay.style.right = "0";
  overlay.style.bottom = "0";
  overlay.style.zIndex = "3";
  overlay.style.pointerEvents = "none";
}

function applyMouseCursorStyle(cursor: HTMLDivElement): void {
  cursor.setAttribute("data-dosui-cursor", "cell");
  cursor.setAttribute("aria-hidden", "true");
  cursor.style.display = "none";
  cursor.style.position = "absolute";
  cursor.style.left = "0";
  cursor.style.top = "0";
  cursor.style.zIndex = "4";
  cursor.style.pointerEvents = "none";
  cursor.style.boxSizing = "border-box";
  cursor.style.borderStyle = "solid";
  cursor.style.borderWidth = "1px";
  cursor.style.opacity = "0.78";
}

function screenTransform(config: CrtEffectConfig, jitterX: number, jitterY: number): string {
  var bend = clamp(config.edgeRefraction, 0, 1);
  var curvature = clamp(config.curvature, 0, 1);
  var scale = 1 + bend * 0.006 + curvature * 0.002;
  return "translate(" + jitterX.toFixed(2) + "px," + jitterY.toFixed(2) + "px) scale(" + scale.toFixed(4) + ")";
}

function cornerGlassBackground(strength: number, width: number): string {
  var highlight = (0.05 + strength * 0.14).toFixed(3);
  var dark = (0.12 + strength * 0.24).toFixed(3);
  var rim = Math.round(width * 100);
  return (
    "radial-gradient(circle at 0 0, rgba(255,255,255," +
    highlight +
    ") 0, rgba(255,255,255,0.04) " +
    rim +
    "%, rgba(0,0,0," +
    dark +
    ") 100%)," +
    "radial-gradient(circle at 100% 0, rgba(255,255,255," +
    highlight +
    ") 0, rgba(255,255,255,0.04) " +
    rim +
    "%, rgba(0,0,0," +
    dark +
    ") 100%)," +
    "radial-gradient(circle at 100% 100%, rgba(255,255,255," +
    highlight +
    ") 0, rgba(255,255,255,0.04) " +
    rim +
    "%, rgba(0,0,0," +
    dark +
    ") 100%)," +
    "radial-gradient(circle at 0 100%, rgba(255,255,255," +
    highlight +
    ") 0, rgba(255,255,255,0.04) " +
    rim +
    "%, rgba(0,0,0," +
    dark +
    ") 100%)"
  );
}

function cornerGlassShadow(strength: number, curvature: number): string {
  var dark = (0.24 + strength * 0.26).toFixed(3);
  var light = (0.08 + strength * 0.14).toFixed(3);
  var blur = Math.round(26 + strength * 54 + curvature * 26);
  return "inset 0 0 " + blur + "px rgba(0,0,0," + dark + "), inset 0 0 " + Math.round(8 + strength * 22) + "px rgba(255,255,255," + light + ")";
}

function createWarpMapDataUrl(strength: number, edgeWidth: number): string {
  var size = 192;
  var canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  var context = canvas.getContext("2d");
  if (!context) {
    return "";
  }
  var image = context.createImageData(size, size);
  var edgeStart = Math.max(0.5, 1 - edgeWidth * 3.6);
  for (var y = 0; y < size; y += 1) {
    for (var x = 0; x < size; x += 1) {
      var nx = (x / (size - 1)) * 2 - 1;
      var ny = (y / (size - 1)) * 2 - 1;
      var r2 = nx * nx + ny * ny;
      var edge = smoothStep(edgeStart, 1, Math.max(Math.abs(nx), Math.abs(ny)));
      var corner = smoothStep(0.45, 1.42, Math.sqrt(r2));
      var warp = strength * (0.42 * r2 + 0.36 * edge + 0.22 * corner);
      var dx = clamp(nx * warp, -1, 1);
      var dy = clamp(ny * warp, -1, 1);
      var offset = (y * size + x) * 4;
      image.data[offset] = Math.round(128 + dx * 127);
      image.data[offset + 1] = Math.round(128 + dy * 127);
      image.data[offset + 2] = 128;
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}

function smoothStep(edge0: number, edge1: number, value: number): number {
  var t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mouseCursorMode(config: MouseConfig): "cell" | "hidden" | "system" {
  if (config.cursor) {
    return config.cursor;
  }
  if (config.enabled && config.hideSystemCursor) {
    return "cell";
  }
  return "system";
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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
