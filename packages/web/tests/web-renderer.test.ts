import { describe, expect, it } from "vitest";
import { createRuntime, defineApp, defineRoute } from "@dosui/core";
import { renderFrameToHtml } from "../src";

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
});
