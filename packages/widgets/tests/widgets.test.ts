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
});
