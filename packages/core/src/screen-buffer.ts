import { charWidth, repeat, splitChars } from "./char";
import { defaultTheme, normalizeColor } from "./theme";
import type { BoxStyleName, CellStyle, Rect, ScreenCell, ScreenSegment } from "./types";

const BOX_CHARS: Record<BoxStyleName, { tl: string; tr: string; bl: string; br: string; h: string; v: string }> = {
  single: { tl: "┌", tr: "┐", bl: "└", br: "┘", h: "─", v: "│" },
  double: { tl: "╔", tr: "╗", bl: "╚", br: "╝", h: "═", v: "║" },
  ascii: { tl: "+", tr: "+", bl: "+", br: "+", h: "-", v: "|" }
};

function makeCell(style?: CellStyle): ScreenCell {
  return {
    ch: " ",
    width: 1,
    fg: style && style.fg ? style.fg : defaultTheme.foreground,
    bg: style && style.bg ? style.bg : defaultTheme.background,
    bold: Boolean(style && style.bold),
    underline: Boolean(style && style.underline),
    inverse: Boolean(style && style.inverse)
  };
}

function sameStyle(a: ScreenCell, b: ScreenCell): boolean {
  return a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.underline === b.underline && a.inverse === b.inverse;
}

export class ScreenBuffer {
  readonly width: number;
  readonly height: number;
  readonly cjk: boolean;
  private cells: ScreenCell[];

  constructor(width: number, height: number, options?: { cjk?: boolean; style?: CellStyle }) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.cjk = options && options.cjk !== undefined ? options.cjk : true;
    this.cells = [];
    this.clear(options && options.style);
  }

  clear(style?: CellStyle): void {
    this.cells = [];
    for (var i = 0; i < this.width * this.height; i += 1) {
      this.cells.push(makeCell(style));
    }
  }

  clone(): ScreenBuffer {
    var copy = new ScreenBuffer(this.width, this.height, { cjk: this.cjk });
    copy.cells = this.cells.map(function (cell) {
      return Object.assign({}, cell);
    });
    return copy;
  }

  get(x: number, y: number): ScreenCell {
    if (!this.inBounds(x, y)) {
      return makeCell();
    }
    return this.cells[this.index(x, y)];
  }

  set(x: number, y: number, ch: string, style?: CellStyle): void {
    if (!this.inBounds(x, y)) {
      return;
    }
    var w = charWidth(ch, this.cjk);
    if (w === 0) {
      return;
    }
    if (w === 2 && x + 1 >= this.width) {
      ch = " ";
      w = 1;
    }
    var base = this.styleCell(ch, w, style);
    this.cells[this.index(x, y)] = base;
    if (w === 2 && this.inBounds(x + 1, y)) {
      var filler = this.styleCell("", 0, style);
      this.cells[this.index(x + 1, y)] = filler;
    }
  }

  writeText(x: number, y: number, text: string, style?: CellStyle): number {
    var cx = x;
    var cy = y;
    var chars = splitChars(text);
    for (var i = 0; i < chars.length; i += 1) {
      var ch = chars[i];
      if (ch === "\n") {
        cy += 1;
        cx = x;
        continue;
      }
      if (cy >= this.height) {
        break;
      }
      var w = charWidth(ch, this.cjk);
      if (w === 0) {
        continue;
      }
      if (cx + w > this.width) {
        cy += 1;
        cx = x;
      }
      if (cy >= this.height) {
        break;
      }
      this.set(cx, cy, ch, style);
      cx += w;
    }
    return cx;
  }

  fillRect(rect: Rect, style?: CellStyle, ch = " "): void {
    var safe = this.clipRect(rect);
    for (var y = safe.y; y < safe.y + safe.height; y += 1) {
      for (var x = safe.x; x < safe.x + safe.width; x += 1) {
        this.set(x, y, ch, style);
      }
    }
  }

  drawBox(rect: Rect, options?: { title?: string; style?: CellStyle; boxStyle?: BoxStyleName }): void {
    var safe = this.clipRect(rect);
    if (safe.width < 2 || safe.height < 2) {
      return;
    }
    var chars = BOX_CHARS[(options && options.boxStyle) || "single"];
    var style = options && options.style;
    this.set(safe.x, safe.y, chars.tl, style);
    this.set(safe.x + safe.width - 1, safe.y, chars.tr, style);
    this.set(safe.x, safe.y + safe.height - 1, chars.bl, style);
    this.set(safe.x + safe.width - 1, safe.y + safe.height - 1, chars.br, style);
    for (var x = safe.x + 1; x < safe.x + safe.width - 1; x += 1) {
      this.set(x, safe.y, chars.h, style);
      this.set(x, safe.y + safe.height - 1, chars.h, style);
    }
    for (var y = safe.y + 1; y < safe.y + safe.height - 1; y += 1) {
      this.set(safe.x, y, chars.v, style);
      this.set(safe.x + safe.width - 1, y, chars.v, style);
    }
    if (options && options.title) {
      var title = " " + options.title + " ";
      this.writeText(safe.x + 2, safe.y, title.slice(0, Math.max(0, safe.width - 4)), style);
    }
  }

  segmentsForLine(y: number): ScreenSegment[] {
    var segments: ScreenSegment[] = [];
    if (y < 0 || y >= this.height) {
      return segments;
    }
    var current: ScreenCell | undefined;
    var text = "";
    for (var x = 0; x < this.width; x += 1) {
      var cell = this.get(x, y);
      if (cell.width === 0) {
        continue;
      }
      if (!current || !sameStyle(current, cell)) {
        if (current) {
          segments.push({
            text: text,
            style: {
              fg: current.fg,
              bg: current.bg,
              bold: current.bold,
              underline: current.underline,
              inverse: current.inverse
            }
          });
        }
        current = cell;
        text = "";
      }
      text += cell.ch || " ";
    }
    if (current) {
      segments.push({
        text: text,
        style: {
          fg: current.fg,
          bg: current.bg,
          bold: current.bold,
          underline: current.underline,
          inverse: current.inverse
        }
      });
    }
    return segments;
  }

  toPlainText(trimRight = false): string {
    var lines: string[] = [];
    for (var y = 0; y < this.height; y += 1) {
      var line = "";
      for (var x = 0; x < this.width; x += 1) {
        var cell = this.get(x, y);
        if (cell.width !== 0) {
          line += cell.ch || " ";
        }
      }
      lines.push(trimRight ? line.replace(/\s+$/g, "") : line);
    }
    return lines.join("\n");
  }

  diffLines(previous?: ScreenBuffer): number[] {
    if (!previous || previous.width !== this.width || previous.height !== this.height) {
      var all: number[] = [];
      for (var y = 0; y < this.height; y += 1) {
        all.push(y);
      }
      return all;
    }
    var changed: number[] = [];
    for (var row = 0; row < this.height; row += 1) {
      var same = true;
      for (var col = 0; col < this.width; col += 1) {
        var a = this.get(col, row);
        var b = previous.get(col, row);
        if (
          a.ch !== b.ch ||
          a.width !== b.width ||
          a.fg !== b.fg ||
          a.bg !== b.bg ||
          a.bold !== b.bold ||
          a.underline !== b.underline ||
          a.inverse !== b.inverse
        ) {
          same = false;
          break;
        }
      }
      if (!same) {
        changed.push(row);
      }
    }
    return changed;
  }

  private styleCell(ch: string, width: 0 | 1 | 2, style?: CellStyle): ScreenCell {
    return {
      ch: ch,
      width: width,
      fg: normalizeColor(defaultTheme, style && style.fg, defaultTheme.foreground),
      bg: normalizeColor(defaultTheme, style && style.bg, defaultTheme.background),
      bold: Boolean(style && style.bold),
      underline: Boolean(style && style.underline),
      inverse: Boolean(style && style.inverse)
    };
  }

  private clipRect(rect: Rect): Rect {
    var x = Math.max(0, Math.floor(rect.x));
    var y = Math.max(0, Math.floor(rect.y));
    var right = Math.min(this.width, Math.floor(rect.x + rect.width));
    var bottom = Math.min(this.height, Math.floor(rect.y + rect.height));
    return {
      x: x,
      y: y,
      width: Math.max(0, right - x),
      height: Math.max(0, bottom - y)
    };
  }

  private inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  private index(x: number, y: number): number {
    return y * this.width + x;
  }
}

export function createEmptyText(width: number): string {
  return repeat(" ", Math.max(0, width));
}

