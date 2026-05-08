import type { ScreenApi } from "./screen-api";
import type { ScreenBuffer } from "./screen-buffer";

export type BoxStyleName = "single" | "double" | "ascii";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextStyle {
  bold?: boolean;
  underline?: boolean;
  inverse?: boolean;
}

export interface CellStyle extends TextStyle {
  fg?: string;
  bg?: string;
}

export interface ScreenCell {
  ch: string;
  width: 0 | 1 | 2;
  fg: string;
  bg: string;
  bold: boolean;
  underline: boolean;
  inverse: boolean;
}

export interface ScreenSegment {
  text: string;
  style: CellStyle;
}

export interface DosTheme {
  name: string;
  background: string;
  foreground: string;
  primary: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
  muted: string;
  border: string;
  input: string;
  selectionForeground: string;
  selectionBackground: string;
  tableHeader: string;
  statusBackground: string;
  statusForeground: string;
}

export interface ScreenConfig {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  maxWidth?: number;
  maxHeight?: number;
  cjk: boolean;
  boxStyle: BoxStyleName;
}

export interface PixelMergeConfig {
  enabled: boolean;
  targetHeight: number;
}

export interface TargetConfig {
  web?: {
    root?: string;
    termux?: boolean;
    legacy?: boolean;
    pixelMerge?: boolean | Partial<PixelMergeConfig>;
  };
  tui?: {
    stdin?: unknown;
    stdout?: unknown;
    stderr?: unknown;
  };
}

export interface LegacyConfig {
  ie11: boolean;
  polyfills: boolean;
  es5: boolean;
}

export interface CrtEffectConfig {
  enabled: boolean;
  curvature: number;
  edgeRefraction: number;
  edgeRefractionWidth: number;
  flicker: number;
  jitter: number;
  noise: number;
  scanlines: boolean;
  vignette: number;
  refreshRateMs: number;
}

export type MouseCursorMode = "cell" | "hidden" | "system";

export interface MouseConfig {
  enabled: boolean;
  hideSystemCursor: boolean;
  cursor?: MouseCursorMode;
  hoverSelection: boolean;
  click: boolean;
}

export interface DosConfig {
  theme?: Partial<DosTheme>;
  screen?: Partial<ScreenConfig>;
  targets?: TargetConfig;
  keymap?: Record<string, string>;
  crt?: Partial<CrtEffectConfig>;
  mouse?: Partial<MouseConfig>;
  legacy?: Partial<LegacyConfig>;
}

export interface DosConfigResolved {
  theme: DosTheme;
  screen: ScreenConfig;
  targets: TargetConfig;
  keymap: Record<string, string>;
  crt: CrtEffectConfig;
  mouse: MouseConfig;
  legacy: LegacyConfig;
}

export interface DosKeyEvent {
  name: string;
  key?: string;
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  meta?: boolean;
  raw?: unknown;
}

export type DosKeyHandler = (event: DosKeyEvent) => void | Promise<void>;

export interface KeyBinding {
  sequence: string;
  handler: DosKeyHandler;
  description?: string;
}

export interface RouteLocation {
  name: string;
  params?: Record<string, unknown>;
}

export interface RenderFrame {
  buffer: ScreenBuffer;
  route: RouteLocation;
  theme: DosTheme;
  config: DosConfigResolved;
  title?: string;
  status?: string;
}

export type RouteHandler<TState extends Record<string, unknown> = Record<string, unknown>> = (
  ctx: DosContext<TState>
) => void | Promise<void>;

export interface DosRoute<TState extends Record<string, unknown> = Record<string, unknown>> {
  name?: string;
  title?: string;
  handler: RouteHandler<TState>;
}

export interface DosAppDefinition<TState extends Record<string, unknown> = Record<string, unknown>> {
  routes: Record<string, DosRoute<TState> | RouteHandler<TState>>;
  defaultRoute?: string;
  theme?: Partial<DosTheme>;
  config?: DosConfig;
  state?: TState;
  actions?: Record<string, (ctx: DosContext<TState>, payload?: unknown) => void | Promise<void>>;
}

export interface DosApp<TState extends Record<string, unknown> = Record<string, unknown>>
  extends DosAppDefinition<TState> {
  routes: Record<string, DosRoute<TState>>;
  defaultRoute: string;
}

export interface NavApi {
  goto(route: string, params?: Record<string, unknown>): void;
  back(): void;
  reload(): void;
  current(): RouteLocation;
}

export interface KeysApi {
  bind(sequence: string, handler: DosKeyHandler, description?: string): void;
  unbind(sequence: string): void;
  list(): KeyBinding[];
}

export interface ThemeApi {
  current(): DosTheme;
  use(theme: Partial<DosTheme>): DosTheme;
  setAccent(color: string): DosTheme;
}

export type DosMouseEventType = "move" | "down" | "up" | "click" | "leave";

export interface MousePosition {
  x: number;
  y: number;
  button?: number;
  inside: boolean;
}

export interface DosMouseEvent extends MousePosition {
  type: DosMouseEventType;
  regionId?: string;
  raw?: unknown;
}

export interface MouseRegion {
  id: string;
  rect: Rect;
  disabled?: boolean;
  description?: string;
  onHover?: (event: DosMouseEvent) => void | Promise<void>;
  onClick?: (event: DosMouseEvent) => void | Promise<void>;
}

export interface MouseApi {
  current(): MousePosition | undefined;
  isOver(rect: Rect): boolean;
  rowIn(rect: Rect): number | undefined;
  register(region: MouseRegion): void;
}

export interface FocusRegion {
  id: string;
  rect: Rect;
  disabled?: boolean;
  description?: string;
  onKey?: DosKeyHandler;
}

export interface FocusApi {
  current(): FocusRegion | undefined;
  id(): string | undefined;
  isFocused(id: string): boolean;
  register(region: FocusRegion): void;
  focus(id: string): boolean;
  next(): boolean;
  previous(): boolean;
  list(): FocusRegion[];
}

export interface DosContext<TState extends Record<string, unknown> = Record<string, unknown>> {
  screen: ScreenApi;
  ui: DosUiApi;
  nav: NavApi;
  keys: KeysApi;
  theme: ThemeApi;
  mouse: MouseApi;
  focus: FocusApi;
  state: TState;
  params: Record<string, unknown>;
  route: RouteLocation;
}

export interface WidgetFactory<TState extends Record<string, unknown> = Record<string, unknown>> {
  (ctx: DosContext<TState>): DosUiApi;
}

export interface ChoiceOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface MenuItem {
  id: string;
  label: string;
  hotkey?: string;
  disabled?: boolean;
  route?: string;
  action?: () => void | Promise<void>;
}

export interface MenuOptions {
  id?: string;
  x?: number;
  y?: number;
  width?: number;
  title?: string;
  items: MenuItem[];
  selectedId?: string;
  vertical?: boolean;
  onHover?: (item: MenuItem, index: number) => void | Promise<void>;
}

export type FormFieldType =
  | "text"
  | "password"
  | "number"
  | "select"
  | "checkbox"
  | "radio"
  | "textarea"
  | "date";

export interface FormField {
  id: string;
  label: string;
  type?: FormFieldType;
  value?: string | number | boolean;
  options?: ChoiceOption[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  width?: number;
  error?: string;
}

export interface FormOptions {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  title?: string;
  fields: FormField[];
  values?: Record<string, unknown>;
  errors?: Record<string, string>;
  submitLabel?: string;
  cancelLabel?: string;
}

export interface FormHandle {
  id: string;
  values: Record<string, string | number | boolean>;
  errors: Record<string, string>;
  valid: boolean;
}

export interface TableColumn<T extends Record<string, unknown> = Record<string, unknown>> {
  key: keyof T | string;
  title: string;
  width?: number;
  align?: "left" | "right" | "center";
  sortable?: boolean;
  formatter?: (value: unknown, row: T, index: number) => string;
}

export interface TableOptions<T extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  title?: string;
  columns: Array<TableColumn<T>>;
  rows: T[];
  page?: number;
  pageSize?: number;
  selectedIndex?: number;
  sortBy?: keyof T | string;
  sortDirection?: "asc" | "desc";
  emptyText?: string;
  onHover?: (index: number, row: T) => void | Promise<void>;
  onSelect?: (index: number, row: T) => void | Promise<void>;
}

export interface TableHandle<T extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  rows: T[];
  page: number;
  pageSize: number;
  totalPages: number;
  selectedIndex?: number;
  hoveredIndex?: number;
  hoveredRow?: T;
}

export interface DialogAction {
  id: string;
  label: string;
  hotkey?: string;
  primary?: boolean;
  action?: () => void | Promise<void>;
}

export interface DialogOptions {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  title?: string;
  message: string | string[];
  actions?: DialogAction[];
  variant?: "info" | "success" | "warning" | "danger";
}

export interface TabItem {
  id: string;
  label: string;
  route?: string;
}

export interface TabsOptions {
  id?: string;
  x?: number;
  y?: number;
  tabs: TabItem[];
  activeId: string;
}

export interface WindowOptions extends Rect {
  id?: string;
  title?: string;
  active?: boolean;
  shadow?: boolean;
}

export interface SearchOptions {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  label?: string;
  value?: string;
  getValue?: () => string;
  placeholder?: string;
  onChange?: (value: string) => void | Promise<void>;
}

export interface PaginationOptions {
  id?: string;
  x?: number;
  y?: number;
  width?: number;
  page: number;
  pageSize: number;
  total: number;
}

export interface InputOptions {
  id: string;
  x: number;
  y: number;
  width: number;
  label?: string;
  value?: string | number | boolean;
  getValue?: () => string | number | boolean | undefined;
  placeholder?: string;
  inputType?: FormFieldType;
  disabled?: boolean;
  error?: string;
  onChange?: (value: string | number | boolean) => void | Promise<void>;
  onKey?: DosKeyHandler;
}

export interface DosUiApi {
  menu(options: MenuOptions): void;
  form(options: FormOptions): FormHandle;
  table<T extends Record<string, unknown>>(options: TableOptions<T>): TableHandle<T>;
  dialog(options: DialogOptions): void;
  confirm(options: DialogOptions): void;
  tabs(options: TabsOptions): void;
  window(options: WindowOptions, render?: () => void): void;
  search(options: SearchOptions): string;
  pagination(options: PaginationOptions): { page: number; totalPages: number };
  input(options: InputOptions): string;
  select(options: InputOptions & { options: ChoiceOption[] }): string;
  checkbox(options: InputOptions): boolean;
  loading(message?: string, rect?: Partial<Rect>): void;
  error(message: string | Error, rect?: Partial<Rect>): void;
}
