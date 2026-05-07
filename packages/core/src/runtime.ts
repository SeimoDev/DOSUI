import { ScreenApi } from "./screen-api";
import { ScreenBuffer } from "./screen-buffer";
import { eventToSequence, keyEvent, normalizeKeySequence } from "./keymap";
import { mergeTheme, resolveConfig } from "./theme";
import type {
  DosApp,
  DosAppDefinition,
  DosConfig,
  DosContext,
  DosKeyEvent,
  DosRoute,
  DosUiApi,
  KeyBinding,
  RenderFrame,
  RouteHandler,
  RouteLocation,
  WidgetFactory
} from "./types";

export interface RuntimeOptions<TState extends Record<string, unknown> = Record<string, unknown>> {
  config?: DosConfig;
  widgets?: WidgetFactory<TState>;
  width?: number;
  height?: number;
}

export function defineRoute<TState extends Record<string, unknown> = Record<string, unknown>>(
  handler: RouteHandler<TState>,
  options?: Omit<DosRoute<TState>, "handler">
): DosRoute<TState> {
  return Object.assign({}, options || {}, { handler: handler });
}

export function defineApp<TState extends Record<string, unknown> = Record<string, unknown>>(
  definition: DosAppDefinition<TState>
): DosApp<TState> {
  var routeNames = Object.keys(definition.routes);
  if (routeNames.length === 0) {
    throw new Error("DOSUI app requires at least one route.");
  }
  var routes: Record<string, DosRoute<TState>> = {};
  for (var i = 0; i < routeNames.length; i += 1) {
    var name = routeNames[i];
    var route = definition.routes[name];
    routes[name] =
      typeof route === "function"
        ? {
            name: name,
            handler: route
          }
        : Object.assign({ name: name }, route);
  }
  var defaultRoute = definition.defaultRoute || routeNames[0];
  if (!routes[defaultRoute]) {
    throw new Error("Default route '" + defaultRoute + "' does not exist.");
  }
  return Object.assign({}, definition, {
    routes: routes,
    defaultRoute: defaultRoute
  });
}

export class DosRuntime<TState extends Record<string, unknown> = Record<string, unknown>> {
  readonly app: DosApp<TState>;
  readonly state: TState;
  private options: RuntimeOptions<TState>;
  private routeStack: RouteLocation[];
  private activeBindings: KeyBinding[] = [];
  private needsReload = false;
  private themeOverride: DosConfig["theme"];

  constructor(app: DosApp<TState>, options?: RuntimeOptions<TState>) {
    this.app = app;
    this.options = options || {};
    this.state = Object.assign({}, app.state || {}) as TState;
    this.routeStack = [{ name: app.defaultRoute, params: {} }];
    this.themeOverride = this.options.config && this.options.config.theme;
  }

  current(): RouteLocation {
    return this.routeStack[this.routeStack.length - 1];
  }

  render(): Promise<RenderFrame> {
    var runtime = this;
    var appConfig = Object.assign({}, this.app.config || {}, this.options.config || {});
    appConfig.theme = Object.assign({}, this.app.theme || {}, this.themeOverride || {}, appConfig.theme || {});
    var resolved = resolveConfig(appConfig, this.app.theme);
    if (this.options.width) {
      resolved.screen.width = this.options.width;
    }
    if (this.options.height) {
      resolved.screen.height = this.options.height;
    }
    var buffer = new ScreenBuffer(resolved.screen.width, resolved.screen.height, {
      cjk: resolved.screen.cjk,
      style: { fg: resolved.theme.foreground, bg: resolved.theme.background }
    });
    var screen = new ScreenApi(buffer, resolved.theme);
    var location = this.current();
    var route = this.app.routes[location.name];
    this.activeBindings = [];
    if (!route) {
      screen.title("Route error");
      screen.box({ x: 1, y: 2, width: resolved.screen.width - 2, height: 5, title: "Missing route", boxStyle: resolved.screen.boxStyle });
      screen.print("Route '" + location.name + "' is not registered.", { x: 3, y: 4, fg: resolved.theme.danger });
      return Promise.resolve(this.frame(buffer, location, resolved, screen));
    }
    var ctx = this.createContext(screen, resolved.theme, location);
    var widgets = this.options.widgets || createEmptyWidgets;
    ctx.ui = widgets(ctx);
    var result: void | Promise<void>;
    try {
      result = route.handler(ctx);
    } catch (error) {
      this.renderError(screen, error);
      return Promise.resolve(this.frame(buffer, location, resolved, screen));
    }
    return Promise.resolve(result)
      .then(function () {
        runtime.needsReload = false;
        return runtime.frame(buffer, location, resolved, screen);
      })
      .catch(function (error) {
        runtime.renderError(screen, error);
        return runtime.frame(buffer, location, resolved, screen);
      });
  }

  dispatchKey(input: string | DosKeyEvent): Promise<boolean> {
    var event = keyEvent(input);
    var sequence = eventToSequence(event);
    var binding: KeyBinding | undefined;
    for (var i = this.activeBindings.length - 1; i >= 0; i -= 1) {
      if (normalizeKeySequence(this.activeBindings[i].sequence) === sequence) {
        binding = this.activeBindings[i];
        break;
      }
    }
    if (!binding) {
      return Promise.resolve(false);
    }
    try {
      return Promise.resolve(binding.handler(event)).then(function () {
        return true;
      });
    } catch (error) {
      return Promise.reject(error);
    }
  }

  setSize(width: number, height: number): void {
    this.options.width = Math.max(1, Math.floor(width));
    this.options.height = Math.max(1, Math.floor(height));
    this.needsReload = true;
  }

  shouldReload(): boolean {
    return this.needsReload;
  }

  private createContext(screen: ScreenApi, theme: RenderFrame["theme"], location: RouteLocation): DosContext<TState> {
    var runtime = this;
    var bindings = this.activeBindings;
    var ctx = {
      screen: screen,
      ui: createEmptyWidgets(undefined as unknown as DosContext<TState>),
      nav: {
        goto: function (route: string, params?: Record<string, unknown>) {
          runtime.routeStack.push({ name: route, params: params || {} });
          runtime.needsReload = true;
        },
        back: function () {
          if (runtime.routeStack.length > 1) {
            runtime.routeStack.pop();
          }
          runtime.needsReload = true;
        },
        reload: function () {
          runtime.needsReload = true;
        },
        current: function () {
          return runtime.current();
        }
      },
      keys: {
        bind: function (sequence: string, handler: (event: DosKeyEvent) => void | Promise<void>, description?: string) {
          bindings.push({ sequence: normalizeKeySequence(sequence), handler: handler, description: description });
        },
        unbind: function (sequence: string) {
          var normalized = normalizeKeySequence(sequence);
          for (var i = bindings.length - 1; i >= 0; i -= 1) {
            if (normalizeKeySequence(bindings[i].sequence) === normalized) {
              bindings.splice(i, 1);
            }
          }
        },
        list: function () {
          return bindings.slice();
        }
      },
      theme: {
        current: function () {
          return theme;
        },
        use: function (partial: RenderFrame["theme"]) {
          runtime.themeOverride = mergeTheme(theme, partial);
          screen.setTheme(runtime.themeOverride as RenderFrame["theme"]);
          return runtime.themeOverride as RenderFrame["theme"];
        },
        setAccent: function (color: string) {
          runtime.themeOverride = mergeTheme(theme, { accent: color, primary: color });
          screen.setTheme(runtime.themeOverride as RenderFrame["theme"]);
          return runtime.themeOverride as RenderFrame["theme"];
        }
      },
      state: this.state,
      params: location.params || {},
      route: location
    } as DosContext<TState>;
    return ctx;
  }

  private frame(buffer: ScreenBuffer, location: RouteLocation, config: RenderFrame["config"], screen: ScreenApi): RenderFrame {
    return {
      buffer: buffer,
      route: location,
      theme: config.theme,
      config: config,
      title: screen.getTitle(),
      status: screen.getStatus()
    };
  }

  private renderError(screen: ScreenApi, error: unknown): void {
    var message = error instanceof Error ? error.message : String(error);
    screen.title("DOSUI runtime error");
    screen.box({ x: 1, y: 2, width: Math.max(10, screen.buffer.width - 2), height: 6, title: "Error", boxStyle: "single" });
    screen.print(message, { x: 3, y: 4, width: Math.max(1, screen.buffer.width - 6), fg: "danger", bold: true });
    screen.status("Error");
  }
}

export function createRuntime<TState extends Record<string, unknown> = Record<string, unknown>>(
  app: DosApp<TState>,
  options?: RuntimeOptions<TState>
): DosRuntime<TState> {
  return new DosRuntime(app, options);
}

function createEmptyWidgets(_ctx: DosContext | undefined): DosUiApi {
  var unavailable = function (): never {
    throw new Error("DOSUI widgets are not installed. Pass a widget factory or use @dosui/web/@dosui/tui.");
  };
  return {
    menu: unavailable,
    form: unavailable,
    table: unavailable,
    dialog: unavailable,
    confirm: unavailable,
    tabs: unavailable,
    window: unavailable,
    search: unavailable,
    pagination: unavailable,
    input: unavailable,
    select: unavailable,
    checkbox: unavailable,
    loading: unavailable,
    error: unavailable
  };
}

