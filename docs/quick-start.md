# Quick Start

Create a new app:

```bash
pnpm dosui init my-dosui-app
cd my-dosui-app
pnpm install
pnpm dev
```

Develop an app in this workspace:

```bash
pnpm install
pnpm build
pnpm --filter dosui-example-admin dev
pnpm --filter dosui-example-admin dev:tui
```

The Web dev server prints the actual URL it uses. If the requested port is busy, DOSUI automatically tries the next port, for example `5173` then `5174`.

Bind the dev server to a custom host or port:

```bash
pnpm --filter dosui-example-admin dev -- --host 0.0.0.0 --port 5174
```

When using `npm run`, the `--` separator is the cleanest way to forward options. DOSUI also tolerates npm's config-style forwarding, such as `npm run dev --host 0.0.0.0`.

Build targets:

```bash
dosui build --target web --entry src/app.ts
dosui build --target legacy-web --entry src/app.ts
dosui build --target tui --entry src/app.ts
```

Web and legacy Web builds also generate `tui.sh` in the site output directory. After deployment, Linux users can open the same app in a terminal:

```bash
curl -fsSL https://your-site.example/tui.sh | bash
```

The launcher is self-contained, embeds the TUI bundle, and requires Node.js 20 or newer on the client machine.

Enable CRT and mouse capture in `dosui.config.ts`:

```ts
export default defineConfig({
  crt: {
    enabled: true,
    curvature: 0.22,
    edgeRefraction: 0.42,
    edgeRefractionWidth: 0.08,
    flicker: 0.08,
    jitter: 0.45,
    noise: 0.12,
    scanlines: true,
    vignette: 0.38,
    refreshRateMs: 80
  },
  mouse: {
    enabled: true,
    hideSystemCursor: true,
    cursor: "cell",
    hoverSelection: true,
    click: true
  }
});
```

High-resolution Web viewports are merged down to a 540p surface by default. Override it in `dosui.config.ts`:

```ts
export default defineConfig({
  targets: {
    web: {
      pixelMerge: { enabled: true, targetHeight: 540 }
    }
  }
});
```

Keyboard focus is automatic for built-in widgets. Press `Tab` or `Shift+Tab` to move between focus regions; use `ctx.focus.id()` when route code needs to make arrow keys or Enter apply only to the focused widget.
