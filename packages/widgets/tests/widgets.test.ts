import { describe, expect, it } from "vitest";
import { createRuntime, defineApp, defineRoute } from "@dosui/core";
import { createDefaultWidgets } from "../src";

describe("widgets", function () {
  it("renders form validation state", async function () {
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          var form = ctx.ui.form({
            id: "user",
            fields: [{ id: "name", label: "Name", required: true }]
          });
          ctx.screen.status(form.valid ? "valid" : "invalid");
        })
      }
    });
    var runtime = createRuntime(app, { widgets: createDefaultWidgets, width: 50, height: 16 });
    var frame = await runtime.render();
    expect(frame.buffer.toPlainText()).toContain("Required");
    expect(frame.status).toBe("invalid");
  });

  it("sorts and pages table rows", async function () {
    var seen: string[] = [];
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          var table = ctx.ui.table({
            id: "customers",
            columns: [{ key: "name", title: "Name" }],
            rows: [{ name: "Beta" }, { name: "Alpha" }],
            sortBy: "name",
            pageSize: 1
          });
          seen = table.rows.map(function (row) {
            return String(row.name);
          });
        })
      }
    });
    var runtime = createRuntime(app, { widgets: createDefaultWidgets, width: 50, height: 16 });
    await runtime.render();
    expect(seen).toEqual(["Alpha"]);
  });

  it("highlights table rows from mouse hover", async function () {
    var hovered = -1;
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          ctx.ui.table({
            id: "customers",
            x: 0,
            y: 0,
            width: 30,
            height: 8,
            columns: [{ key: "name", title: "Name", width: 12 }],
            rows: [{ name: "Alpha" }, { name: "Beta" }],
            onHover: function (index) {
              hovered = index;
            }
          });
        })
      }
    });
    var runtime = createRuntime(app, { widgets: createDefaultWidgets, width: 40, height: 10 });
    await runtime.render();
    expect(await runtime.dispatchMouse("move", 3, 3)).toBe(true);
    var frame = await runtime.render();
    expect(hovered).toBe(1);
    expect(frame.buffer.get(3, 3).bg).toBe(frame.theme.selectionBackground);
  });

  it("registers widget focus regions", async function () {
    var focusId = "";
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          ctx.ui.menu({ id: "main", y: 0, items: [{ id: "one", label: "One" }] });
          ctx.ui.search({ id: "search", x: 0, y: 2, width: 20 });
          focusId = ctx.focus.id() || "";
        })
      }
    });
    var runtime = createRuntime(app, { widgets: createDefaultWidgets, width: 40, height: 10 });
    await runtime.render();
    expect(focusId).toBe("menu:main");
    expect(await runtime.dispatchKey("tab")).toBe(true);
    await runtime.render();
    expect(runtime.shouldReload()).toBe(false);
  });

  it("edits form values from focused keyboard input", async function () {
    var values: Record<string, unknown> = { name: "A", tier: "A", active: false };
    var app = defineApp({
      routes: {
        home: defineRoute(function (ctx) {
          ctx.ui.form({
            id: "customer",
            fields: [
              { id: "name", label: "Name" },
              {
                id: "tier",
                label: "Tier",
                type: "select",
                options: [
                  { value: "A", label: "A - Strategic" },
                  { value: "B", label: "B - Standard" }
                ]
              },
              { id: "active", label: "Active", type: "checkbox" }
            ],
            values: values
          });
        })
      }
    });
    var runtime = createRuntime(app, { widgets: createDefaultWidgets, width: 60, height: 16 });
    await runtime.render();
    expect(await runtime.dispatchKey("tab")).toBe(true);
    expect(await runtime.dispatchKey({ name: "Z", key: "Z" })).toBe(true);
    expect(await runtime.dispatchKey({ name: "Y", key: "Y" })).toBe(true);
    expect(values.name).toBe("AZY");

    await runtime.render();
    expect(await runtime.dispatchKey("tab")).toBe(true);
    expect(await runtime.dispatchKey("space")).toBe(true);
    expect(values.tier).toBe("B");

    await runtime.render();
    expect(await runtime.dispatchKey("tab")).toBe(true);
    expect(await runtime.dispatchKey("space")).toBe(true);
    expect(values.active).toBe(true);
  });
});
