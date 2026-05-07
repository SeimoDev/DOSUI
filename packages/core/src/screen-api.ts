import { clipText, padText, repeat, visualWidth } from "./char";
import { normalizeColor } from "./theme";
import type { BoxStyleName, CellStyle, DosTheme, Rect } from "./types";
import { ScreenBuffer } from "./screen-buffer";

export interface PrintOptions extends CellStyle {
  x?: number;
  y?: number;
  width?: number;
  align?: "left" | "right" | "center";
}

export interface BoxOptions extends Rect {
  title?: string;
  boxStyle?: BoxStyleName;
  style?: CellStyle;
}

export class ScreenApi {
  readonly buffer: ScreenBuffer;
  private theme: DosTheme;
  private cursorX = 0;
  private cursorY = 0;
  private titleText?: string;
  private statusText?: string;

  constructor(buffer: ScreenBuffer, theme: DosTheme) {
    this.buffer = buffer;
    this.theme = theme;
  }

  setTheme(theme: DosTheme): void {
    this.theme = theme;
  }

  clear(style?: CellStyle): void {
    this.buffer.clear(this.resolveStyle(style));
    this.cursorX = 0;
    this.cursorY = 0;
  }

  print(text: string, options?: PrintOptions): void {
    var x = options && options.x !== undefined ? options.x : this.cursorX;
    var y = options && options.y !== undefined ? options.y : this.cursorY;
    var width = options && options.width !== undefined ? options.width : this.buffer.width - x;
    var line = options && options.align ? padText(String(text), width, options.align, this.buffer.cjk) : clipText(String(text), width, this.buffer.cjk);
    this.buffer.writeText(x, y, line, this.resolveStyle(options));
    this.cursorX = x + visualWidth(line, this.buffer.cjk);
    this.cursorY = y;
  }

  line(y: number, text: string, options?: PrintOptions): void {
    this.print(text, Object.assign({}, options || {}, { x: options && options.x !== undefined ? options.x : 0, y: y }));
  }

  fill(rect: Rect, style?: CellStyle, ch = " "): void {
    this.buffer.fillRect(rect, this.resolveStyle(style), ch);
  }

  box(options: BoxOptions): void {
    this.buffer.drawBox(options, {
      title: options.title,
      boxStyle: options.boxStyle || "single",
      style: this.resolveStyle(Object.assign({ fg: this.theme.border }, options.style || {}))
    });
  }

  title(text: string): void {
    this.titleText = text;
    this.fill({ x: 0, y: 0, width: this.buffer.width, height: 1 }, { fg: this.theme.selectionForeground, bg: this.theme.primary, bold: true });
    this.print(clipText(" " + text + " ", this.buffer.width, this.buffer.cjk), {
      x: 0,
      y: 0,
      width: this.buffer.width,
      fg: this.theme.selectionForeground,
      bg: this.theme.primary,
      bold: true
    });
  }

  status(text: string): void {
    this.statusText = text;
    var y = this.buffer.height - 1;
    this.fill({ x: 0, y: y, width: this.buffer.width, height: 1 }, { fg: this.theme.statusForeground, bg: this.theme.statusBackground });
    this.print(" " + text + repeat(" ", this.buffer.width), {
      x: 0,
      y: y,
      width: this.buffer.width,
      fg: this.theme.statusForeground,
      bg: this.theme.statusBackground
    });
  }

  moveTo(x: number, y: number): void {
    this.cursorX = Math.max(0, Math.min(this.buffer.width - 1, x));
    this.cursorY = Math.max(0, Math.min(this.buffer.height - 1, y));
  }

  getTitle(): string | undefined {
    return this.titleText;
  }

  getStatus(): string | undefined {
    return this.statusText;
  }

  private resolveStyle(style?: CellStyle): CellStyle {
    return {
      fg: normalizeColor(this.theme, style && style.fg, this.theme.foreground),
      bg: normalizeColor(this.theme, style && style.bg, this.theme.background),
      bold: style && style.bold,
      underline: style && style.underline,
      inverse: style && style.inverse
    };
  }
}

