# DOSUI API

## Config

`dosui.config.ts` exports `defineConfig({ theme, screen, targets, keymap, legacy })`.

- `theme`: black-background DOS palette with configurable `primary`, `accent`, `success`, `warning`, `danger`, and `muted` colors.
- `screen`: fixed character geometry, CJK width handling, and box style.
- `targets`: Web/TUI target options, including Termux Browser touch controls.
- `legacy`: IE11-oriented legacy build flags.

## Runtime

- `defineApp({ routes, defaultRoute, state, theme, config })`
- `defineRoute(ctx => { ... })`
- `createRuntime(app, { widgets, config, width, height })`

Each render creates a `ctx` with:

- `ctx.screen.clear/title/status/box/print/fill`
- `ctx.ui.menu/form/table/dialog/confirm/tabs/window/search/pagination/input/select/checkbox/loading/error`
- `ctx.nav.goto/back/reload/current`
- `ctx.keys.bind/unbind/list`
- `ctx.theme.current/use/setAccent`

## Data Flow

Business code calls command-style APIs. The runtime records key bindings and draws widgets into a virtual character buffer. Web and TUI renderers diff or serialize the buffer, normalize input events, dispatch actions, and re-render.

