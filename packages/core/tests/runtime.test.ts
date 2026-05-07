import { describe, expect, it } from "vitest";
import { createRuntime, defineApp, defineRoute } from "../src";

describe("DosRuntime", function () {
  it("renders a route into a frame", async function () {
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          ctx.screen.title("Home");
          ctx.screen.print("Ready", { x: 1, y: 2 });
        })
      }
    });
    var runtime = createRuntime(app, { width: 20, height: 8 });
    var frame = await runtime.render();
    expect(frame.title).toBe("Home");
    expect(frame.buffer.toPlainText()).toContain("Ready");
  });

  it("dispatches registered key bindings", async function () {
    var app = defineApp({
      state: { saved: false },
      routes: {
        home: defineRoute(function (ctx) {
          ctx.keys.bind("ctrl+s", function () {
            ctx.state.saved = true;
          });
        })
      }
    });
    var runtime = createRuntime(app);
    await runtime.render();
    expect(await runtime.dispatchKey({ name: "s", ctrl: true })).toBe(true);
    expect(runtime.state.saved).toBe(true);
  });
});
