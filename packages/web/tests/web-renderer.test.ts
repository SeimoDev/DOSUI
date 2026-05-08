import { describe, expect, it } from "vitest";
import { createRuntime, defineApp, defineRoute } from "@dosui/core";
import { isTermuxBrowserLike, renderFrameToHtml, resolvePixelMergeViewport } from "../src";

describe("web renderer", function () {
  it("renders escaped HTML spans from a frame", async function () {
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          ctx.screen.print("<DOSUI>", { x: 0, y: 0 });
        })
      }
    });
    var frame = await createRuntime(app, { width: 12, height: 3 }).render();
    expect(renderFrameToHtml(frame)).toContain("&lt;DOSUI&gt;");
    expect(renderFrameToHtml(frame)).toContain("<span");
  });

  it("keeps CRT and mouse config in rendered frames", async function () {
    var app = defineApp({
      config: {
        crt: { enabled: true, curvature: 0.3, edgeRefraction: 0.5 },
        mouse: { enabled: true, hideSystemCursor: true, cursor: "cell" }
      },
      routes: {
        home: defineRoute(function (ctx) {
          ctx.screen.print("CRT", { x: 0, y: 0 });
        })
      }
    });
    var frame = await createRuntime(app, { width: 12, height: 3 }).render();
    expect(frame.config.crt.enabled).toBe(true);
    expect(frame.config.crt.curvature).toBe(0.3);
    expect(frame.config.crt.edgeRefraction).toBe(0.5);
    expect(frame.config.mouse.hideSystemCursor).toBe(true);
    expect(frame.config.mouse.cursor).toBe("cell");
  });

  it("detects mobile Termux-like browsers", function () {
    expect(isTermuxBrowserLike("Mozilla/5.0 Android Mobile Termux")).toBe(true);
  });

  it("merges high-resolution viewports down to a 540p surface", function () {
    expect(resolvePixelMergeViewport(1920, 1080)).toEqual({
      active: true,
      width: 960,
      height: 540,
      scale: 2,
      offsetX: 0,
      offsetY: 0,
      targetHeight: 540
    });
    expect(resolvePixelMergeViewport(800, 500).active).toBe(false);
    expect(resolvePixelMergeViewport(390, 844).active).toBe(false);
    expect(resolvePixelMergeViewport(1920, 1080, false).active).toBe(false);
  });
});
