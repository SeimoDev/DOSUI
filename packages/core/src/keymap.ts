import type { DosKeyEvent } from "./types";

const KEY_ALIASES: Record<string, string> = {
  arrowup: "up",
  arrowdown: "down",
  arrowleft: "left",
  arrowright: "right",
  escape: "esc",
  " ": "space",
  return: "enter"
};

export function normalizeKeyName(name: string): string {
  var lower = String(name || "").toLowerCase();
  return KEY_ALIASES[lower] || lower;
}

export function normalizeKeySequence(sequence: string): string {
  var parts = String(sequence || "")
    .split("+")
    .map(function (part) {
      return part.trim().toLowerCase();
    })
    .filter(Boolean);
  var key = parts.pop() || "";
  var mods = parts.sort();
  mods.push(normalizeKeyName(key));
  return mods.join("+");
}

export function eventToSequence(event: DosKeyEvent): string {
  var parts: string[] = [];
  if (event.alt) {
    parts.push("alt");
  }
  if (event.ctrl) {
    parts.push("ctrl");
  }
  if (event.meta) {
    parts.push("meta");
  }
  if (event.shift) {
    parts.push("shift");
  }
  parts.sort();
  parts.push(normalizeKeyName(event.name || event.key || ""));
  return parts.join("+");
}

export function keyEvent(input: string | DosKeyEvent): DosKeyEvent {
  if (typeof input !== "string") {
    return {
      name: normalizeKeyName(input.name || input.key || ""),
      key: input.key,
      ctrl: Boolean(input.ctrl),
      alt: Boolean(input.alt),
      shift: Boolean(input.shift),
      meta: Boolean(input.meta),
      raw: input.raw
    };
  }
  return { name: normalizeKeyName(input), key: input };
}

