export function isCjkCodePoint(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2329 && code <= 0x232a) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  );
}

export function charWidth(ch: string, cjk = true): 0 | 1 | 2 {
  if (!ch) {
    return 0;
  }
  var code = ch.codePointAt(0) || 0;
  if (code === 0 || (code < 32 && code !== 9)) {
    return 0;
  }
  if (code >= 0x300 && code <= 0x36f) {
    return 0;
  }
  return cjk && isCjkCodePoint(code) ? 2 : 1;
}

export function splitChars(text: string): string[] {
  return Array.from(text || "");
}

export function visualWidth(text: string, cjk = true): number {
  return splitChars(text).reduce(function (sum, ch) {
    return sum + charWidth(ch, cjk);
  }, 0);
}

export function clipText(text: string, width: number, cjk = true): string {
  var out = "";
  var used = 0;
  var chars = splitChars(text);
  for (var i = 0; i < chars.length; i += 1) {
    var w = charWidth(chars[i], cjk);
    if (used + w > width) {
      break;
    }
    out += chars[i];
    used += w;
  }
  return out;
}

export function padText(text: string, width: number, align: "left" | "right" | "center" = "left", cjk = true): string {
  var clipped = clipText(text, width, cjk);
  var remaining = Math.max(0, width - visualWidth(clipped, cjk));
  if (align === "right") {
    return repeat(" ", remaining) + clipped;
  }
  if (align === "center") {
    var left = Math.floor(remaining / 2);
    return repeat(" ", left) + clipped + repeat(" ", remaining - left);
  }
  return clipped + repeat(" ", remaining);
}

export function repeat(ch: string, count: number): string {
  var out = "";
  for (var i = 0; i < count; i += 1) {
    out += ch;
  }
  return out;
}

