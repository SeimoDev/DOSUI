# DOSUI API

## Config

`dosui.config.ts` exports `defineConfig({ theme, screen, targets, keymap, crt, mouse, legacy })`.

- `theme`: black-background DOS palette with configurable `primary`, `accent`, `success`, `warning`, `danger`, and `muted` colors.
- `screen`: fixed character geometry, CJK width handling, and box style.
- `targets`: Web/TUI target options, including Termux Browser touch controls and `targets.web.pixelMerge`.
- `targets.web.pixelMerge`: Web-only low-resolution compositor. It defaults to enabled and merges viewports larger than the 960x540 target down to a 540p surface before scaling back to the screen. Use `false` to disable it or `{ enabled: true, targetHeight: 540 }` to tune the target height.
- `crt`: optional Web CRT simulation with `enabled`, `curvature`, `edgeRefraction`, `edgeRefractionWidth`, `flicker`, `jitter`, `noise`, `scanlines`, `vignette`, and `refreshRateMs`.
- `mouse`: pointer capture options with `enabled`, `hideSystemCursor`, `cursor`, `hoverSelection`, and `click`. `cursor` can be `"cell"`, `"hidden"`, or `"system"`; `"cell"` hides the browser cursor and draws a glowing DOS character cell at the hooked mouse position.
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
- `ctx.mouse.current/isOver/rowIn/register`
- `ctx.focus.current/id/isFocused/register/focus/next/previous/list`

Mouse-aware widgets register character-cell regions during render. Menus, tabs, and tables highlight hovered items automatically; tables can also receive `onHover(index, row)` and `onSelect(index, row)` callbacks to sync pointer selection into app state.

Focus-aware widgets register focus regions during render. The runtime handles `Tab` and `Shift+Tab` by default, cycling through enabled regions in render order, then dispatches unbound key input to the focused region. Menus, tabs, search/input fields, forms, and tables expose focus visuals automatically; application code can use `ctx.focus.id()` to scope keyboard behavior to the active region.

Editable widgets update state through `onChange` callbacks. `ctx.ui.form({ values })` wires built-in input, select, radio, and checkbox fields back to the provided `values` object, while `ctx.ui.search/input/select/checkbox` can be controlled directly with `value`, optional `getValue`, and `onChange`.

## Data Flow

Business code calls command-style APIs. The runtime records key bindings and draws widgets into a virtual character buffer. Web and TUI renderers diff or serialize the buffer, normalize input events, dispatch actions, and re-render.
