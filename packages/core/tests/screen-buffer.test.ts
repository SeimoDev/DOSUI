import { describe, expect, it } from "vitest";
import { ScreenBuffer, charWidth, visualWidth } from "../src";

describe("ScreenBuffer", function () {
  it("writes ASCII text into fixed rows", function () {
    var buffer = new ScreenBuffer(10, 2);
    buffer.writeText(0, 0, "DOSUI");
    expect(buffer.toPlainText(true).split("\n")[0]).toBe("DOSUI");
  });

  it("handles CJK double-width cells", function () {
    var buffer = new ScreenBuffer(8, 1);
    buffer.writeText(0, 0, "客户A");
    expect(charWidth("客")).toBe(2);
    expect(visualWidth("客户A")).toBe(5);
    expect(buffer.get(1, 0).width).toBe(0);
  });

  it("draws box borders", function () {
    var buffer = new ScreenBuffer(8, 4);
    buffer.drawBox({ x: 0, y: 0, width: 8, height: 4 }, { title: "X" });
    expect(buffer.toPlainText(true).split("\n")[0]).toContain("X");
  });
});

