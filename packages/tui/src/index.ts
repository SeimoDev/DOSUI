import {
  createRuntime,
  type DosApp,
  type DosConfig,
  type DosKeyEvent,
  type RenderFrame,
  type RuntimeOptions,
  type ScreenBuffer,
  type ScreenSegment
} from "@dosui/core";
import { createDefaultWidgets } from "@dosui/widgets";

export interface TuiRendererOptions extends RuntimeOptions {
  config?: DosConfig;
  stdin?: NodeJS.ReadStream;
  stdout?: NodeJS.WriteStream;
  stderr?: NodeJS.WriteStream;
  trueColor?: boolean;
}

export class TuiRenderer {
  readonly runtime: ReturnType<typeof createRuntime>;
  private stdin: NodeJS.ReadStream;
  private stdout: NodeJS.WriteStream;
  private stderr: NodeJS.WriteStream;
  private options: TuiRendererOptions;
  private previous?: ScreenBuffer;
  private disposed = false;
  private onDataRef: (data: Buffer) => void;
  private onResizeRef: () => void;

  constructor(app: DosApp, options?: TuiRendererOptions) {
    this.options = options || {};
    this.stdin = this.options.stdin || process.stdin;
    this.stdout = this.options.stdout || process.stdout;
    this.stderr = this.options.stderr || process.stderr;
    this.runtime = createRuntime(app, Object.assign({}, this.options, { widgets: createDefaultWidgets }));
    this.onDataRef = this.onData.bind(this);
    this.onResizeRef = this.resizeToTerminal.bind(this);
  }

  start(): Promise<TuiRenderer> {
    var renderer = this;
    this.stdout.write("\x1b[?25l\x1b[2J\x1b[H");
    if (this.stdin.setRawMode) {
      this.stdin.setRawMode(true);
    }
    this.stdin.resume();
    this.stdin.on("data", this.onDataRef);
    this.stdout.on("resize", this.onResizeRef);
    this.resizeToTerminal();
    return this.render().then(function () {
      return renderer;
    });
  }

  stop(): void {
    this.disposed = true;
    this.stdin.off("data", this.onDataRef);
    this.stdout.off("resize", this.onResizeRef);
    if (this.stdin.setRawMode) {
      this.stdin.setRawMode(false);
    }
    this.stdout.write("\x1b[0m\x1b[?25h\n");
  }

  render(): Promise<RenderFrame> {
    var renderer = this;
    return this.runtime.render().then(function (frame) {
      if (!renderer.disposed) {
        renderer.stdout.write(renderFrameToAnsi(frame, renderer.previous, { trueColor: renderer.options.trueColor }));
        renderer.previous = frame.buffer.clone();
      }
      return frame;
    });
  }

  private onData(data: Buffer): void {
    var renderer = this;
    var event = ansiToDosKeyEvent(data);
    if (!event) {
      return;
    }
    if (event.name === "c" && event.ctrl) {
      this.stop();
      return;
    }
    this.runtime
      .dispatchKey(event)
      .then(function (handled) {
        if (handled || renderer.runtime.shouldReload()) {
          renderer.render();
        }
      })
      .catch(function (error) {
        renderer.stderr.write(String(error instanceof Error ? error.stack || error.message : error) + "\n");
      });
  }

  private resizeToTerminal(): void {
    var width = this.stdout.columns || this.options.width || 80;
    var height = this.stdout.rows || this.options.height || 25;
    this.runtime.setSize(width, height);
  }
}

export function runTui(app: DosApp, options?: TuiRendererOptions): Promise<TuiRenderer> {
  return new TuiRenderer(app, options).start();
}

export function createTuiRenderer(app: DosApp, options?: TuiRendererOptions): TuiRenderer {
  return new TuiRenderer(app, options);
}

export function renderFrameToAnsi(frame: RenderFrame, previous?: ScreenBuffer, options?: { trueColor?: boolean }): string {
  var output = previous ? "" : "\x1b[2J";
  var changed = frame.buffer.diffLines(previous);
  for (var i = 0; i < changed.length; i += 1) {
    var y = changed[i];
    output += "\x1b[" + (y + 1) + ";1H";
    var segments = frame.buffer.segmentsForLine(y);
    for (var s = 0; s < segments.length; s += 1) {
      output += segmentToAnsi(segments[s], options);
    }
    output += "\x1b[0m";
  }
  return output;
}

export function ansiToDosKeyEvent(data: Buffer): DosKeyEvent | undefined {
  var text = data.toString("utf8");
  if (text === "\u0003") {
    return { name: "c", ctrl: true, raw: data };
  }
  if (text === "\r" || text === "\n") {
    return { name: "enter", raw: data };
  }
  if (text === "\t") {
    return { name: "tab", raw: data };
  }
  if (text === "\u007f" || text === "\b") {
    return { name: "backspace", raw: data };
  }
  if (text === "\u001b[3~") {
    return { name: "delete", raw: data };
  }
  if (text === "\u001b") {
    return { name: "esc", raw: data };
  }
  var arrows: Record<string, string> = {
    "\u001b[A": "up",
    "\u001b[B": "down",
    "\u001b[C": "right",
    "\u001b[D": "left"
  };
  if (arrows[text]) {
    return { name: arrows[text], raw: data };
  }
  var code = data[0];
  if (code >= 1 && code <= 26) {
    return { name: String.fromCharCode(code + 96), ctrl: true, raw: data };
  }
  if (text.length === 1) {
    return { name: text, key: text, raw: data };
  }
  return undefined;
}

function segmentToAnsi(segment: ScreenSegment, options?: { trueColor?: boolean }): string {
  var fg = segment.style.inverse ? segment.style.bg : segment.style.fg;
  var bg = segment.style.inverse ? segment.style.fg : segment.style.bg;
  var out = "";
  out += colorToAnsi(fg || "#d9ffd9", false, options);
  out += colorToAnsi(bg || "#000000", true, options);
  if (segment.style.bold) {
    out += "\x1b[1m";
  }
  if (segment.style.underline) {
    out += "\x1b[4m";
  }
  return out + segment.text;
}

function colorToAnsi(color: string, background: boolean, options?: { trueColor?: boolean }): string {
  var rgb = parseHex(color);
  if (!rgb) {
    return "";
  }
  if (options && options.trueColor === false) {
    return "\x1b[" + ((background ? 40 : 30) + basicColor(rgb)) + "m";
  }
  return "\x1b[" + (background ? "48" : "38") + ";2;" + rgb.r + ";" + rgb.g + ";" + rgb.b + "m";
}

function parseHex(color: string): { r: number; g: number; b: number } | undefined {
  var value = String(color || "").replace("#", "");
  if (value.length === 3) {
    value = value.charAt(0) + value.charAt(0) + value.charAt(1) + value.charAt(1) + value.charAt(2) + value.charAt(2);
  }
  if (!/^[0-9a-f]{6}$/i.test(value)) {
    return undefined;
  }
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16)
  };
}

function basicColor(rgb: { r: number; g: number; b: number }): number {
  var max = Math.max(rgb.r, rgb.g, rgb.b);
  if (max < 80) {
    return 0;
  }
  if (rgb.r >= rgb.g && rgb.r >= rgb.b) {
    return rgb.g > 120 ? 3 : 1;
  }
  if (rgb.g >= rgb.r && rgb.g >= rgb.b) {
    return rgb.r > 120 ? 3 : 2;
  }
  return 4;
}
