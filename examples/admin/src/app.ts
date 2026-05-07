import { defineApp, defineRoute } from "@dosui/core";

interface Customer extends Record<string, unknown> {
  id: string;
  name: string;
  tier: string;
  city: string;
  status: string;
  balance: number;
}

interface AdminState extends Record<string, unknown> {
  query: string;
  page: number;
  selectedIndex: number;
  saved: boolean;
}

const customers: Customer[] = [
  { id: "C-1001", name: "Alpha Manufacturing", tier: "A", city: "Shanghai", status: "Active", balance: 128400 },
  { id: "C-1002", name: "Northwind Trading", tier: "B", city: "Beijing", status: "Active", balance: 82400 },
  { id: "C-1003", name: "Green Field Labs", tier: "A", city: "Shenzhen", status: "Review", balance: 45000 },
  { id: "C-1004", name: "Metro Services", tier: "C", city: "Chengdu", status: "Paused", balance: 9200 },
  { id: "C-1005", name: "Oceanic Retail", tier: "B", city: "Guangzhou", status: "Active", balance: 68800 },
  { id: "C-1006", name: "River Logistics", tier: "A", city: "Hangzhou", status: "Active", balance: 105600 },
  { id: "C-1007", name: "客户服务中心", tier: "B", city: "Suzhou", status: "Review", balance: 38800 }
];

export default defineApp<AdminState>({
  defaultRoute: "customers",
  state: {
    query: "",
    page: 1,
    selectedIndex: 0,
    saved: false
  },
  routes: {
    customers: defineRoute(function (ctx) {
      var state = ctx.state;
      var rows = filterRows(customers, state.query);
      var selected = rows[Math.min(state.selectedIndex, Math.max(0, rows.length - 1))];

      ctx.screen.title("DOSUI Customer Console");
      ctx.ui.menu({
        y: 1,
        selectedId: "customers",
        items: [
          { id: "customers", label: "Customers", hotkey: "alt+1", route: "customers" },
          { id: "edit", label: "Edit", hotkey: "f2", route: "edit" },
          {
            id: "save",
            label: "Save",
            hotkey: "ctrl+s",
            action: function () {
              state.saved = true;
            }
          }
        ]
      });
      ctx.ui.tabs({
        y: 2,
        activeId: "list",
        tabs: [
          { id: "list", label: "List", route: "customers" },
          { id: "edit", label: "Editor", route: "edit" }
        ]
      });
      ctx.ui.search({
        id: "customer-search",
        x: 2,
        y: 4,
        width: 44,
        value: state.query,
        getValue: function () {
          return state.query;
        },
        placeholder: "name, city, tier",
        onChange: function (value) {
          state.query = value;
          state.page = 1;
          state.selectedIndex = 0;
        }
      });
      ctx.ui.table<Customer>({
        id: "customers",
        x: 2,
        y: 6,
        width: ctx.screen.buffer.width - 4,
        height: ctx.screen.buffer.height - 8,
        title: "Customer Query",
        rows: rows,
        columns: [
          { key: "id", title: "ID", width: 9 },
          { key: "name", title: "Name", width: 24 },
          { key: "tier", title: "Tier", width: 6, align: "center", sortable: true },
          { key: "city", title: "City", width: 12 },
          { key: "status", title: "Status", width: 10 },
          {
            key: "balance",
            title: "Balance",
            width: 12,
            align: "right",
            formatter: function (value) {
              return "$" + Number(value || 0).toLocaleString("en-US");
            }
          }
        ],
        page: state.page,
        pageSize: 8,
        selectedIndex: state.selectedIndex,
        sortBy: "name",
        onHover: function (index) {
          state.selectedIndex = index;
        },
        onSelect: function (_index, row) {
          ctx.nav.goto("edit", { id: row.id });
        }
      });

      if (state.saved) {
        ctx.ui.dialog({
          id: "saved",
          title: "Saved",
          message: "Changes queued successfully.",
          variant: "success"
        });
      }

      ctx.keys.bind("down", function () {
        if (ctx.focus.id() === "table:customers") {
          state.selectedIndex = Math.min(rows.length - 1, state.selectedIndex + 1);
        }
      });
      ctx.keys.bind("up", function () {
        if (ctx.focus.id() === "table:customers") {
          state.selectedIndex = Math.max(0, state.selectedIndex - 1);
        }
      });
      ctx.keys.bind("enter", function () {
        if (ctx.focus.id() === "table:customers" && selected) {
          ctx.nav.goto("edit", { id: selected.id });
        }
      });
      ctx.keys.bind("esc", function () {
        state.saved = false;
      });
      var focus = ctx.focus.current();
      ctx.screen.status(
        "Tab focus: " + (focus && focus.description ? focus.description : focus ? focus.id : "none") + "  UP/DN select  Enter edit  Ctrl+S save"
      );
    }),
    edit: defineRoute(function (ctx) {
      var id = String(ctx.params.id || customers[Math.min(ctx.state.selectedIndex, customers.length - 1)].id);
      var customer = customers.filter(function (item) {
        return item.id === id;
      })[0];
      ctx.screen.title("DOSUI Customer Editor");
      ctx.ui.menu({
        y: 1,
        selectedId: "edit",
        items: [
          { id: "list", label: "Back", hotkey: "esc", route: "customers" },
          {
            id: "save",
            label: "Save",
            hotkey: "ctrl+s",
            action: function () {
              ctx.state.saved = true;
              ctx.nav.goto("customers");
            }
          }
        ]
      });
      ctx.ui.form({
        id: "editor",
        x: 4,
        y: 4,
        width: Math.min(70, ctx.screen.buffer.width - 8),
        title: "Edit Customer",
        values: customer,
        fields: [
          { id: "id", label: "Customer ID", value: customer.id, disabled: true },
          { id: "name", label: "Name", value: customer.name, required: true },
          {
            id: "tier",
            label: "Tier",
            type: "select",
            value: customer.tier,
            options: [
              { value: "A", label: "A - Strategic" },
              { value: "B", label: "B - Standard" },
              { value: "C", label: "C - Watch" }
            ]
          },
          { id: "city", label: "City", value: customer.city, required: true },
          {
            id: "status",
            label: "Status",
            type: "radio",
            value: customer.status,
            options: [
              { value: "Active", label: "Active" },
              { value: "Review", label: "Review" },
              { value: "Paused", label: "Paused" }
            ]
          },
          { id: "balance", label: "Balance", type: "number", value: customer.balance }
        ],
        submitLabel: "Ctrl+S Save",
        cancelLabel: "ESC Back"
      });
      ctx.keys.bind("esc", function () {
        ctx.nav.back();
      });
      var focus = ctx.focus.current();
      ctx.screen.status(
        "Tab focus: " +
          (focus && focus.description ? focus.description : focus ? focus.id : "none") +
          "  Type edit  Backspace delete  Space/Arrow select  ESC back  Ctrl+S save"
      );
    })
  }
});

function filterRows(rows: Customer[], query: string): Customer[] {
  var term = String(query || "").toLowerCase();
  if (!term) {
    return rows;
  }
  return rows.filter(function (row) {
    return [row.name, row.city, row.tier, row.status].join(" ").toLowerCase().indexOf(term) >= 0;
  });
}
