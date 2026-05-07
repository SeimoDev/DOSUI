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
  DosMouseEvent,
  DosMouseEventType,
  DosRoute,
  DosUiApi,
  FocusRegion,
  KeyBinding,
  MousePosition,
  MouseRegion,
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
  private activeMouseRegions: MouseRegion[] = [];
  private activeFocusRegions: FocusRegion[] = [];
  private mousePosition?: MousePosition;
  private focusedRegionId?: string;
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
    this.activeMouseRegions = [];
    this.activeFocusRegions = [];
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
      if (sequence === "tab") {
        return Promise.resolve(this.moveFocus(1));
      }
      if (sequence === "shift+tab") {
        return Promise.resolve(this.moveFocus(-1));
      }
      var focus = this.currentFocusRegion();
      if (focus && !focus.disabled && focus.onKey) {
        var runtime = this;
        try {
          return Promise.resolve(focus.onKey(event)).then(function () {
            runtime.needsReload = true;
            return true;
          });
        } catch (error) {
          return Promise.reject(error);
        }
      }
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

  setMousePosition(x: number, y: number, button?: number): boolean {
    var next = {
      x: Math.max(0, Math.floor(x)),
      y: Math.max(0, Math.floor(y)),
      button: button,
      inside: true
    };
    var changed =
      !this.mousePosition ||
      this.mousePosition.x !== next.x ||
      this.mousePosition.y !== next.y ||
      this.mousePosition.button !== next.button ||
      this.mousePosition.inside !== next.inside;
    this.mousePosition = next;
    if (changed) {
      this.needsReload = true;
    }
    return changed;
  }

  clearMousePosition(): boolean {
    var changed = Boolean(this.mousePosition && this.mousePosition.inside);
    this.mousePosition = undefined;
    if (changed) {
      this.needsReload = true;
    }
    return changed;
  }

  dispatchMouse(type: DosMouseEventType, x: number, y: number, button?: number, raw?: unknown): Promise<boolean> {
    var runtime = this;
    if (type === "leave") {
      return Promise.resolve(this.clearMousePosition());
    }
    var changed = this.setMousePosition(x, y, button);
    var region = this.findMouseRegion(x, y);
    if (type === "click" || type === "down") {
      this.focusAt(x, y);
    }
    var event: DosMouseEvent = {
      type: type,
      x: Math.max(0, Math.floor(x)),
      y: Math.max(0, Math.floor(y)),
      button: button,
      inside: true,
      regionId: region && region.id,
      raw: raw
    };
    var handler = region && !region.disabled ? (type === "move" ? region.onHover : type === "click" || type === "down" ? region.onClick : undefined) : undefined;
    if (!handler) {
      return Promise.resolve(changed);
    }
    return Promise.resolve(handler(event)).then(function () {
      runtime.needsReload = true;
      return true;
    });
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
          runtime.focusedRegionId = undefined;
          runtime.needsReload = true;
        },
        back: function () {
          if (runtime.routeStack.length > 1) {
            runtime.routeStack.pop();
          }
          runtime.focusedRegionId = undefined;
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
      mouse: {
        current: function () {
          return runtime.mousePosition && runtime.mousePosition.inside ? Object.assign({}, runtime.mousePosition) : undefined;
        },
        isOver: function (rect) {
          var current = runtime.mousePosition;
          return Boolean(
            current &&
              current.inside &&
              current.x >= rect.x &&
              current.y >= rect.y &&
              current.x < rect.x + rect.width &&
              current.y < rect.y + rect.height
          );
        },
        rowIn: function (rect) {
          var current = runtime.mousePosition;
          if (
            !current ||
            !current.inside ||
            current.x < rect.x ||
            current.y < rect.y ||
            current.x >= rect.x + rect.width ||
            current.y >= rect.y + rect.height
          ) {
            return undefined;
          }
          return current.y - rect.y;
        },
        register: function (region: MouseRegion) {
          runtime.activeMouseRegions.push(region);
        }
      },
      focus: {
        current: function () {
          return runtime.currentFocusRegion();
        },
        id: function () {
          return runtime.focusedRegionId;
        },
        isFocused: function (id: string) {
          return runtime.focusedRegionId === id;
        },
        register: function (region: FocusRegion) {
          runtime.activeFocusRegions.push(region);
          if (!region.disabled && !runtime.focusedRegionId) {
            runtime.focusedRegionId = region.id;
          }
        },
        focus: function (id: string) {
          return runtime.focusRegion(id);
        },
        next: function () {
          return runtime.moveFocus(1);
        },
        previous: function () {
          return runtime.moveFocus(-1);
        },
        list: function () {
          return runtime.activeFocusRegions.slice();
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

  private findMouseRegion(x: number, y: number): MouseRegion | undefined {
    for (var i = this.activeMouseRegions.length - 1; i >= 0; i -= 1) {
      var region = this.activeMouseRegions[i];
      var rect = region.rect;
      if (!region.disabled && x >= rect.x && y >= rect.y && x < rect.x + rect.width && y < rect.y + rect.height) {
        return region;
      }
    }
    return undefined;
  }

  private currentFocusRegion(): FocusRegion | undefined {
    if (!this.focusedRegionId) {
      return undefined;
    }
    for (var i = 0; i < this.activeFocusRegions.length; i += 1) {
      if (this.activeFocusRegions[i].id === this.focusedRegionId) {
        return this.activeFocusRegions[i];
      }
    }
    return undefined;
  }

  private focusRegion(id: string): boolean {
    for (var i = 0; i < this.activeFocusRegions.length; i += 1) {
      var region = this.activeFocusRegions[i];
      if (region.id === id && !region.disabled) {
        if (this.focusedRegionId !== id) {
          this.focusedRegionId = id;
          this.needsReload = true;
        }
        return true;
      }
    }
    return false;
  }

  private focusAt(x: number, y: number): boolean {
    for (var i = this.activeFocusRegions.length - 1; i >= 0; i -= 1) {
      var region = this.activeFocusRegions[i];
      var rect = region.rect;
      if (!region.disabled && x >= rect.x && y >= rect.y && x < rect.x + rect.width && y < rect.y + rect.height) {
        return this.focusRegion(region.id);
      }
    }
    return false;
  }

  private moveFocus(direction: 1 | -1): boolean {
    var regions = this.activeFocusRegions.filter(function (region) {
      return !region.disabled;
    });
    if (regions.length === 0) {
      return false;
    }
    var currentIndex = -1;
    for (var i = 0; i < regions.length; i += 1) {
      if (regions[i].id === this.focusedRegionId) {
        currentIndex = i;
        break;
      }
    }
    var nextIndex = currentIndex < 0 ? (direction > 0 ? 0 : regions.length - 1) : (currentIndex + direction + regions.length) % regions.length;
    this.focusedRegionId = regions[nextIndex].id;
    this.needsReload = true;
    return true;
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
