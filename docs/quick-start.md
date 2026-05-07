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

Build targets:

```bash
dosui build --target web --entry src/app.ts
dosui build --target legacy-web --entry src/app.ts
dosui build --target tui --entry src/app.ts
```

