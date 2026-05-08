# DOSUI

DOSUI is a TypeScript framework for building black-background DOS-style applications without writing DOM, CSS, or terminal ANSI code. Application authors write command-style business logic, and DOSUI renders the same virtual character screen to Web, Node TUI, and mobile/Termux-style browsers.

The Web renderer also supports optional CRT monitor simulation and mouse capture: the viewport can show curved glass, edge refraction, scanlines, flicker, and jitter; pointer movement is mapped onto character cells, the hooked cursor can appear as a glowing DOS cell, and widgets can highlight rows or menu items under the pointer.

On high-resolution Web viewports, DOSUI automatically composites the screen at 540p and scales it back up for a merged-pixel DOS display.

## Packages

- `@dosui/core`: app definition, runtime, routing, themes, key bindings, virtual screen buffer.
- `@dosui/widgets`: forms, menus, tables, dialogs, tabs, windows, search, pagination, loading and error states.
- `@dosui/web`: IE11-oriented DOM renderer using `<pre>` and inline spans.
- `@dosui/tui`: Node terminal renderer using ANSI diff output.
- `@dosui/cli`: `dosui init`, `dosui dev`, and `dosui build`.

## Quick Start

```bash
pnpm install
pnpm build
pnpm --filter dosui-example-admin dev
```

Open `http://localhost:5173` for the browser demo, or run:

```bash
pnpm --filter dosui-example-admin dev:tui
```

The Web dev server accepts `--host` and `--port`, for example `pnpm --filter dosui-example-admin dev -- --host 0.0.0.0 --port 5174`.

When you build a Web site, DOSUI also emits `/tui.sh`. After deployment, Linux users can run:

```bash
curl -fsSL https://your-site.example/tui.sh | bash
```

## Application Shape

```ts
import { defineApp, defineRoute } from "@dosui/core";

export default defineApp({
  routes: {
    home: defineRoute(function (ctx) {
      ctx.screen.title("DOSUI");
      ctx.screen.print("Hello", { x: 2, y: 3, fg: "primary" });
      ctx.ui.table({
        id: "rows",
        columns: [{ key: "name", title: "Name" }],
        rows: [{ name: "Alpha" }]
      });
      ctx.screen.status("Ctrl+S save");
    })
  }
});
```

See `docs/` for API and compatibility notes.

## License

DOSUI is released under the GPL-3.0-only license. See [LICENSE](./LICENSE).
