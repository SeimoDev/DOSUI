import { describe, expect, it } from "vitest";
import { createRuntime, defineApp, defineRoute } from "@dosui/core";
import { ansiToDosKeyEvent, renderFrameToAnsi } from "../src";

describe("tui renderer", function () {
  it("renders ANSI output", async function () {
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          ctx.screen.print("DOSUI", { x: 0, y: 0 });
        })
      }
    });
    var frame = await createRuntime(app, { width: 10, height: 2 }).render();
    expect(renderFrameToAnsi(frame)).toContain("DOSUI");
    expect(renderFrameToAnsi(frame)).toContain("\x1b[2J");
  });

  it("normalizes terminal keys", function () {
    expect(ansiToDosKeyEvent(Buffer.from("\u001b[A"))?.name).toBe("up");
    expect(ansiToDosKeyEvent(Buffer.from("\u007f"))?.name).toBe("backspace");
    expect(ansiToDosKeyEvent(Buffer.from("\u001b[3~"))?.name).toBe("delete");
    expect(ansiToDosKeyEvent(Buffer.from("\u0003"))).toMatchObject({ name: "c", ctrl: true });
  });
});
