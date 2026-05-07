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

  it("exposes mouse coordinates to routes", async function () {
    var app = defineApp({
      state: { hover: "" },
      routes: {
        home: defineRoute(function (ctx) {
          ctx.mouse.register({
            id: "row",
            rect: { x: 2, y: 3, width: 10, height: 1 },
            onHover: function () {
              ctx.state.hover = "row";
            }
          });
          if (ctx.mouse.isOver({ x: 2, y: 3, width: 10, height: 1 })) {
            ctx.screen.print("hover", { x: 2, y: 3 });
          }
        })
      }
    });
    var runtime = createRuntime(app, { width: 20, height: 8 });
    await runtime.render();
    expect(await runtime.dispatchMouse("move", 4, 3)).toBe(true);
    var frame = await runtime.render();
    expect(runtime.state.hover).toBe("row");
    expect(frame.buffer.toPlainText()).toContain("hover");
  });

  it("cycles focus regions with Tab and Shift+Tab", async function () {
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          ctx.focus.register({ id: "first", rect: { x: 0, y: 0, width: 5, height: 1 }, description: "First" });
          ctx.focus.register({ id: "second", rect: { x: 0, y: 1, width: 5, height: 1 }, description: "Second" });
          ctx.screen.print(ctx.focus.id() || "none", { x: 0, y: 2 });
        })
      }
    });
    var runtime = createRuntime(app, { width: 20, height: 8 });
    var first = await runtime.render();
    expect(first.buffer.toPlainText()).toContain("first");
    expect(await runtime.dispatchKey("tab")).toBe(true);
    var second = await runtime.render();
    expect(second.buffer.toPlainText()).toContain("second");
    expect(await runtime.dispatchKey({ name: "tab", shift: true })).toBe(true);
    var back = await runtime.render();
    expect(back.buffer.toPlainText()).toContain("first");
  });

  it("dispatches unbound keys to the focused region", async function () {
    var app = defineApp({
      state: { text: "" },
      routes: {
        home: defineRoute(function (ctx) {
          ctx.focus.register({
            id: "editor",
            rect: { x: 0, y: 0, width: 10, height: 1 },
            onKey: function (event) {
              ctx.state.text += event.key || event.name;
            }
          });
        })
      }
    });
    var runtime = createRuntime(app);
    await runtime.render();
    expect(await runtime.dispatchKey({ name: "x", key: "x" })).toBe(true);
    expect(runtime.state.text).toBe("x");
  });
});
