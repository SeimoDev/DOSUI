import {
  clipText,
  padText,
  repeat,
  visualWidth,
  type ChoiceOption,
  type DialogOptions,
  type DosContext,
  type DosKeyEvent,
  type DosTheme,
  type DosUiApi,
  type FormField,
  type FormFieldType,
  type FormHandle,
  type FormOptions,
  type InputOptions,
  type MenuOptions,
  type PaginationOptions,
  type Rect,
  type SearchOptions,
  type TableColumn,
  type TableHandle,
  type TableOptions,
  type TabsOptions,
  type WindowOptions
} from "@dosui/core";

type Row = Record<string, unknown>;

export function createDefaultWidgets(ctx: DosContext): DosUiApi {
  return {
    menu: function (options) {
      renderMenu(ctx, options);
    },
    form: function (options) {
      return renderForm(ctx, options);
    },
    table: function <T extends Row>(options: TableOptions<T>) {
      return renderTable(ctx, options);
    },
    dialog: function (options) {
      renderDialog(ctx, options);
    },
    confirm: function (options) {
      renderDialog(ctx, Object.assign({ actions: defaultConfirmActions() }, options));
    },
    tabs: function (options) {
      renderTabs(ctx, options);
    },
    window: function (options, render) {
      renderWindow(ctx, options, render);
    },
    search: function (options) {
      return renderSearch(ctx, options);
    },
    pagination: function (options) {
      return renderPagination(ctx, options);
    },
    input: function (options) {
      return renderInput(ctx, options);
    },
    select: function (options) {
      return renderSelect(ctx, options);
    },
    checkbox: function (options) {
      return renderCheckbox(ctx, options);
    },
    loading: function (message, rect) {
      renderLoading(ctx, message || "Loading...", rect);
    },
    error: function (message, rect) {
      renderError(ctx, message, rect);
    }
  };
}

export function renderMenu(ctx: DosContext, options: MenuOptions): void {
  var theme = ctx.theme.current();
  var x = options.x === undefined ? 0 : options.x;
  var y = options.y === undefined ? 1 : options.y;
  var width = options.width || ctx.screen.buffer.width - x;
  var items = options.items || [];
  if (options.title) {
    ctx.screen.print(options.title, { x: x, y: y, width: width, fg: theme.primary, bold: true });
    y += 1;
  }
  var menuFocusId = focusId("menu", options.id || String(x) + ":" + String(y));
  if (options.vertical) {
    var boxHeight = items.length + 2;
    registerFocusRegion(ctx, menuFocusId, { x: x, y: y, width: width, height: boxHeight }, options.title || "Menu");
    var verticalFocused = ctx.focus.isFocused(menuFocusId);
    ctx.screen.box({
      x: x,
      y: y,
      width: width,
      height: boxHeight,
      title: options.id || "Menu",
      style: { fg: verticalFocused ? theme.accent : theme.border, bold: verticalFocused }
    });
    for (var i = 0; i < items.length; i += 1) {
      var item = items[i];
      var itemRect = { x: x + 2, y: y + 1 + i, width: width - 4, height: 1 };
      var hovered = ctx.mouse.isOver(itemRect);
      var active = hovered || (options.selectedId ? options.selectedId === item.id : i === 0);
      var label = (item.hotkey ? item.hotkey + " " : "") + item.label;
      ctx.screen.print(padText(label, width - 4), {
        x: x + 2,
        y: y + 1 + i,
        width: width - 4,
        fg: item.disabled ? theme.muted : active ? theme.selectionForeground : theme.foreground,
        bg: active ? theme.selectionBackground : theme.background,
        bold: active,
        underline: verticalFocused && active
      });
      registerMenuRegion(ctx, options, item, i, itemRect);
      bindMenuItem(ctx, item);
    }
    return;
  }
  registerFocusRegion(ctx, menuFocusId, { x: x, y: y, width: width, height: 1 }, options.title || "Menu");
  var horizontalFocused = ctx.focus.isFocused(menuFocusId);
  var cursor = x;
  for (var j = 0; j < items.length; j += 1) {
    var menuItem = items[j];
    var text = " " + menuItem.label + (menuItem.hotkey ? " " + menuItem.hotkey : "") + " ";
    var itemWidth = visualWidth(text);
    var horizontalRect = { x: cursor, y: y, width: itemWidth, height: 1 };
    var selected = ctx.mouse.isOver(horizontalRect) || (options.selectedId ? options.selectedId === menuItem.id : j === 0);
    ctx.screen.print(text, {
      x: cursor,
      y: y,
      width: Math.min(width - (cursor - x), itemWidth),
      fg: menuItem.disabled ? theme.muted : selected ? theme.selectionForeground : theme.foreground,
      bg: selected ? theme.selectionBackground : theme.tableHeader,
      bold: selected,
      underline: horizontalFocused && selected
    });
    registerMenuRegion(ctx, options, menuItem, j, horizontalRect);
    cursor += itemWidth + 1;
    bindMenuItem(ctx, menuItem);
  }
}

export function renderForm(ctx: DosContext, options: FormOptions): FormHandle {
  var theme = ctx.theme.current();
  var x = options.x === undefined ? 1 : options.x;
  var y = options.y === undefined ? 3 : options.y;
  var width = options.width || ctx.screen.buffer.width - x - 1;
  var fields = options.fields || [];
  var values: Record<string, string | number | boolean> = {};
  var errors: Record<string, string> = {};
  var height = Math.max(5, fields.length * 2 + 4);
  var formFocusId = focusId("form", options.id);
  registerFocusRegion(ctx, formFocusId, { x: x, y: y, width: width, height: height }, options.title || options.id);
  var formFocused = ctx.focus.isFocused(formFocusId);
  ctx.screen.box({ x: x, y: y, width: width, height: height, title: options.title || options.id, style: { fg: formFocused ? theme.accent : theme.border } });
  for (var i = 0; i < fields.length; i += 1) {
    var field = fields[i];
    var rawValue =
      options.values && options.values[field.id] !== undefined
        ? options.values[field.id]
        : field.value !== undefined
          ? field.value
          : field.type === "checkbox"
            ? false
            : "";
    var value = normalizeFormValue(rawValue);
    values[field.id] = value;
    var explicitError = (options.errors && options.errors[field.id]) || field.error;
    if (explicitError) {
      errors[field.id] = explicitError;
    } else if (field.required && (value === "" || value === false || value === undefined || value === null)) {
      errors[field.id] = "Required";
    }
    var rowY = y + 2 + i * 2;
    var inputX = x + Math.min(18, Math.max(8, Math.floor(width / 3)));
    var inputWidth = Math.max(8, width - (inputX - x) - 3);
    ctx.screen.print(field.label, { x: x + 2, y: rowY, width: inputX - x - 3, fg: field.disabled ? theme.muted : theme.foreground });
    if (field.type === "select" || field.type === "radio") {
      renderSelect(ctx, {
        id: field.id,
        x: inputX,
        y: rowY,
        width: inputWidth,
        value: value,
        getValue: formFieldValue(options, field),
        placeholder: field.placeholder,
        disabled: field.disabled,
        error: errors[field.id],
        onChange: formFieldChange(options, field),
        options: field.options || []
      });
    } else if (field.type === "checkbox") {
      renderCheckbox(ctx, {
        id: field.id,
        x: inputX,
        y: rowY,
        width: inputWidth,
        value: value,
        getValue: formFieldValue(options, field),
        disabled: field.disabled,
        error: errors[field.id],
        onChange: formFieldChange(options, field)
      });
    } else {
      renderInput(ctx, {
        id: field.id,
        x: inputX,
        y: rowY,
        width: field.width || inputWidth,
        value: value,
        getValue: formFieldValue(options, field),
        placeholder: field.placeholder,
        inputType: field.type || "text",
        disabled: field.disabled,
        error: errors[field.id],
        onChange: formFieldChange(options, field)
      });
    }
    if (errors[field.id]) {
      ctx.screen.print(errors[field.id], { x: inputX, y: rowY + 1, width: inputWidth, fg: theme.danger });
    }
  }
  var footer = "[" + (options.submitLabel || "Submit") + "]  [" + (options.cancelLabel || "Cancel") + "]";
  ctx.screen.print(footer, { x: x + 2, y: y + height - 2, width: width - 4, fg: theme.accent, bold: true });
  return {
    id: options.id,
    values: values,
    errors: errors,
    valid: Object.keys(errors).length === 0
  };
}

export function renderTable<T extends Row>(ctx: DosContext, options: TableOptions<T>): TableHandle<T> {
  var theme = ctx.theme.current();
  var x = options.x === undefined ? 1 : options.x;
  var y = options.y === undefined ? 3 : options.y;
  var width = options.width || ctx.screen.buffer.width - x - 1;
  var height = options.height || Math.min(12, ctx.screen.buffer.height - y - 2);
  var tableFocusId = focusId("table", options.id);
  registerFocusRegion(ctx, tableFocusId, { x: x, y: y, width: width, height: height }, options.title || options.id);
  var tableFocused = ctx.focus.isFocused(tableFocusId);
  var pageSize = Math.max(1, options.pageSize || Math.max(1, height - 4));
  var page = Math.max(1, options.page || 1);
  var sortedRows = sortRows(options.rows || [], options.sortBy, options.sortDirection);
  var totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  page = Math.min(page, totalPages);
  var visible = sortedRows.slice((page - 1) * pageSize, page * pageSize);
  var dataRect = { x: x + 2, y: y + 2, width: Math.max(1, width - 4), height: Math.max(1, height - 4) };
  var hoveredRowOffset = ctx.mouse.rowIn(dataRect);
  var hoveredIndex =
    hoveredRowOffset !== undefined && hoveredRowOffset >= 0 && hoveredRowOffset < visible.length ? (page - 1) * pageSize + hoveredRowOffset : undefined;
  var selectedIndex = hoveredIndex !== undefined ? hoveredIndex : options.selectedIndex;
  var columns = fitColumns(options.columns, width - 4);
  ctx.screen.box({ x: x, y: y, width: width, height: height, title: options.title || options.id, style: { fg: tableFocused ? theme.accent : theme.border, bold: tableFocused } });
  var headerY = y + 1;
  var cursor = x + 2;
  for (var c = 0; c < columns.length; c += 1) {
    ctx.screen.print(padText(columns[c].title, columns[c].width || 8), {
      x: cursor,
      y: headerY,
      width: columns[c].width || 8,
      fg: theme.primary,
      bg: theme.tableHeader,
      bold: true
    });
    cursor += (columns[c].width || 8) + 1;
  }
  if (visible.length === 0) {
    ctx.screen.print(options.emptyText || "No records", { x: x + 2, y: y + 3, width: width - 4, fg: theme.muted, align: "center" });
  } else {
    for (var r = 0; r < visible.length && r < height - 4; r += 1) {
      var row = visible[r];
      var rowY = y + 2 + r;
      var absoluteIndex = (page - 1) * pageSize + r;
      var selected = selectedIndex === absoluteIndex;
      cursor = x + 2;
      registerTableRowRegion(ctx, options, absoluteIndex, row, { x: x + 2, y: rowY, width: Math.max(1, width - 4), height: 1 });
      for (var k = 0; k < columns.length; k += 1) {
        var col = columns[k];
        var raw = row[col.key as keyof T];
        var text = col.formatter ? col.formatter(raw, row, r) : raw === undefined || raw === null ? "" : String(raw);
        ctx.screen.print(padText(text, col.width || 8, col.align || "left"), {
          x: cursor,
          y: rowY,
          width: col.width || 8,
          fg: selected ? theme.selectionForeground : theme.foreground,
          bg: selected ? theme.selectionBackground : theme.background
        });
        cursor += (col.width || 8) + 1;
      }
    }
  }
  renderPagination(ctx, {
    id: options.id + "-pager",
    x: x + 2,
    y: y + height - 2,
    width: width - 4,
    page: page,
    pageSize: pageSize,
    total: sortedRows.length
  });
  return {
    id: options.id,
    rows: visible,
    page: page,
    pageSize: pageSize,
    totalPages: totalPages,
    selectedIndex: selectedIndex,
    hoveredIndex: hoveredIndex,
    hoveredRow: hoveredIndex !== undefined ? sortedRows[hoveredIndex] : undefined
  };
}

export function renderDialog(ctx: DosContext, options: DialogOptions): void {
  var theme = ctx.theme.current();
  var lines = Array.isArray(options.message) ? options.message : String(options.message).split(/\r?\n/g);
  var width = options.width || Math.min(ctx.screen.buffer.width - 4, Math.max(32, maxLine(lines) + 6));
  var height = options.height || Math.max(7, lines.length + 5);
  var x = options.x === undefined ? Math.max(0, Math.floor((ctx.screen.buffer.width - width) / 2)) : options.x;
  var y = options.y === undefined ? Math.max(1, Math.floor((ctx.screen.buffer.height - height) / 2)) : options.y;
  var variant = options.variant || "info";
  var color = variant === "danger" ? theme.danger : variant === "warning" ? theme.warning : variant === "success" ? theme.success : theme.accent;
  ctx.screen.fill({ x: x, y: y, width: width, height: height }, { fg: theme.foreground, bg: theme.background });
  ctx.screen.box({ x: x, y: y, width: width, height: height, title: options.title || "Dialog", style: { fg: color, bold: true } });
  for (var i = 0; i < lines.length && i < height - 4; i += 1) {
    ctx.screen.print(lines[i], { x: x + 2, y: y + 2 + i, width: width - 4 });
  }
  var actions = options.actions || [{ id: "ok", label: "OK", primary: true, hotkey: "enter" }];
  var footer = actions
    .map(function (action) {
      return action.primary ? "<" + action.label + ">" : "[" + action.label + "]";
    })
    .join(" ");
  ctx.screen.print(footer, { x: x + 2, y: y + height - 2, width: width - 4, fg: color, bold: true, align: "center" });
  for (var j = 0; j < actions.length; j += 1) {
    if (actions[j].hotkey && actions[j].action) {
      ctx.keys.bind(actions[j].hotkey as string, actions[j].action as () => void | Promise<void>, actions[j].label);
    }
  }
}

export function renderTabs(ctx: DosContext, options: TabsOptions): void {
  var theme = ctx.theme.current();
  var x = options.x === undefined ? 1 : options.x;
  var y = options.y === undefined ? 1 : options.y;
  var totalWidth = 0;
  for (var t = 0; t < options.tabs.length; t += 1) {
    totalWidth += visualWidth(" " + options.tabs[t].label + " ") + 1;
  }
  var tabsFocusId = focusId("tabs", options.id || String(x) + ":" + String(y));
  registerFocusRegion(ctx, tabsFocusId, { x: x, y: y, width: Math.max(1, totalWidth), height: 1 }, "Tabs");
  var tabsFocused = ctx.focus.isFocused(tabsFocusId);
  var cursor = x;
  for (var i = 0; i < options.tabs.length; i += 1) {
    var tab = options.tabs[i];
    var active = tab.id === options.activeId;
    var label = " " + tab.label + " ";
    ctx.screen.print(label, {
      x: cursor,
      y: y,
      width: visualWidth(label),
      fg: active ? theme.selectionForeground : tabsFocused ? theme.accent : theme.foreground,
      bg: active ? theme.selectionBackground : theme.tableHeader,
      bold: active,
      underline: tabsFocused
    });
    if (tab.route) {
      (function (route) {
        ctx.keys.bind("alt+" + String(i + 1), function () {
          ctx.nav.goto(route);
        });
      })(tab.route);
    }
    if (tab.route) {
      (function (route, tabId, tabX, tabWidth) {
        registerClickRegion(ctx, "tab:" + tabId, { x: tabX, y: y, width: tabWidth, height: 1 }, function () {
          ctx.nav.goto(route);
        });
      })(tab.route, tab.id, cursor, visualWidth(label));
    }
    cursor += visualWidth(label) + 1;
  }
}

export function renderWindow(ctx: DosContext, options: WindowOptions, render?: () => void): void {
  var theme = ctx.theme.current();
  if (options.shadow) {
    ctx.screen.fill({ x: options.x + 1, y: options.y + 1, width: options.width, height: options.height }, { fg: theme.muted, bg: theme.tableHeader });
  }
  ctx.screen.box({
    x: options.x,
    y: options.y,
    width: options.width,
    height: options.height,
    title: options.title || options.id,
    style: { fg: options.active === false ? theme.muted : theme.border }
  });
  if (render) {
    render();
  }
}

export function renderSearch(ctx: DosContext, options: SearchOptions): string {
  var x = options.x === undefined ? 1 : options.x;
  var y = options.y === undefined ? 2 : options.y;
  var label = options.label || "Search";
  ctx.screen.print(label + ":", { x: x, y: y, width: Math.min(label.length + 1, options.width || 10), fg: "primary" });
  return renderInput(ctx, {
    id: options.id,
    x: x + label.length + 2,
    y: y,
    width: Math.max(8, (options.width || 30) - label.length - 2),
    value: options.value || "",
    getValue: options.getValue,
    placeholder: options.placeholder || "type keyword",
    onChange: options.onChange
      ? function (value) {
          return options.onChange ? options.onChange(String(value)) : undefined;
        }
      : undefined
  });
}

export function renderPagination(ctx: DosContext, options: PaginationOptions): { page: number; totalPages: number } {
  var totalPages = Math.max(1, Math.ceil(options.total / Math.max(1, options.pageSize)));
  var page = Math.max(1, Math.min(options.page, totalPages));
  var text = "Page " + page + "/" + totalPages + "  Total " + options.total + "  Size " + options.pageSize;
  ctx.screen.print(text, {
    x: options.x === undefined ? 1 : options.x,
    y: options.y === undefined ? ctx.screen.buffer.height - 2 : options.y,
    width: options.width || ctx.screen.buffer.width - 2,
    fg: "muted"
  });
  return { page: page, totalPages: totalPages };
}

export function renderInput(ctx: DosContext, options: InputOptions): string {
  var theme = ctx.theme.current();
  var inputFocusId = focusId("input", options.id);
  registerFocusRegion(
    ctx,
    inputFocusId,
    { x: options.x, y: options.y, width: options.width, height: options.error ? 2 : 1 },
    options.label || options.id,
    options.disabled,
    options.onKey || (options.onChange ? createInputKeyHandler(options) : undefined)
  );
  var focused = ctx.focus.isFocused(inputFocusId);
  var value = currentInputText(options);
  var placeholder = value === "" && options.placeholder ? options.placeholder : "";
  var raw = placeholder || (options.inputType === "password" && value ? repeat("*", value.length) : value);
  var fg = options.disabled ? theme.muted : value ? theme.foreground : theme.muted;
  if (options.label) {
    ctx.screen.print(options.label, { x: options.x, y: options.y, width: Math.min(options.label.length, options.width), fg: theme.foreground });
  }
  ctx.screen.print("[" + padText(raw, Math.max(1, options.width - 2)) + "]", {
    x: options.x,
    y: options.y,
    width: options.width,
    fg: focused ? theme.selectionForeground : fg,
    bg: focused ? theme.selectionBackground : options.disabled ? theme.background : theme.input,
    bold: focused
  });
  if (options.error) {
    ctx.screen.print(options.error, { x: options.x, y: options.y + 1, width: options.width, fg: theme.danger });
  }
  return value;
}

export function renderSelect(ctx: DosContext, options: InputOptions & { options: ChoiceOption[] }): string {
  var value = currentInputText(options);
  var selected = findOption(options.options, value);
  renderInput(
    ctx,
    Object.assign({}, options, {
      value: selected ? selected.label : value,
      getValue: undefined,
      placeholder: options.placeholder || "select",
      onChange: undefined,
      onKey: !options.disabled && options.onChange ? createSelectKeyHandler(options) : undefined
    })
  );
  return value;
}

export function renderCheckbox(ctx: DosContext, options: InputOptions): boolean {
  var theme = ctx.theme.current();
  var checkboxFocusId = focusId("checkbox", options.id);
  var checked = checkedInput(options);
  var text = "[" + (checked ? "x" : " ") + "]" + (options.label ? " " + options.label : "");
  registerFocusRegion(
    ctx,
    checkboxFocusId,
    { x: options.x, y: options.y, width: options.width, height: options.error ? 2 : 1 },
    options.label || options.id,
    options.disabled,
    options.onChange ? createCheckboxKeyHandler(options) : undefined
  );
  if (options.onChange && !options.disabled) {
    registerClickRegion(ctx, checkboxFocusId, { x: options.x, y: options.y, width: Math.max(3, options.width), height: 1 }, function () {
      return options.onChange ? options.onChange(!checkedInput(options)) : undefined;
    });
  }
  var focused = ctx.focus.isFocused(checkboxFocusId);
  ctx.screen.print(text, {
    x: options.x,
    y: options.y,
    width: options.width,
    fg: options.disabled ? theme.muted : focused ? theme.selectionForeground : theme.foreground,
    bg: focused ? theme.selectionBackground : theme.background,
    bold: focused
  });
  if (options.error) {
    ctx.screen.print(options.error, { x: options.x, y: options.y + 1, width: options.width, fg: theme.danger });
  }
  return checked;
}

export function renderLoading(ctx: DosContext, message: string, rect?: Partial<Rect>): void {
  var area = centerRect(ctx, rect, Math.max(24, message.length + 6), 5);
  ctx.screen.box({ x: area.x, y: area.y, width: area.width, height: area.height, title: "Loading" });
  ctx.screen.print(message, { x: area.x + 2, y: area.y + 2, width: area.width - 4, fg: "accent", align: "center" });
}

export function renderError(ctx: DosContext, message: string | Error, rect?: Partial<Rect>): void {
  var text = message instanceof Error ? message.message : String(message);
  var area = centerRect(ctx, rect, Math.max(30, Math.min(ctx.screen.buffer.width - 2, text.length + 6)), 6);
  ctx.screen.box({ x: area.x, y: area.y, width: area.width, height: area.height, title: "Error", style: { fg: "danger", bold: true } });
  ctx.screen.print(text, { x: area.x + 2, y: area.y + 2, width: area.width - 4, fg: "danger" });
}

function bindMenuItem(ctx: DosContext, item: MenuOptions["items"][number]): void {
  if (!item.hotkey || item.disabled) {
    return;
  }
  ctx.keys.bind(item.hotkey, function () {
    if (item.route) {
      ctx.nav.goto(item.route);
    }
    if (item.action) {
      return item.action();
    }
    return undefined;
  }, item.label);
}

function registerMenuRegion(ctx: DosContext, options: MenuOptions, item: MenuOptions["items"][number], index: number, rect: Rect): void {
  ctx.mouse.register({
    id: "menu:" + (options.id || "default") + ":" + item.id,
    rect: rect,
    disabled: item.disabled,
    description: item.label,
    onHover: function () {
      if (options.onHover) {
        return options.onHover(item, index);
      }
      return undefined;
    },
    onClick: function () {
      if (item.disabled) {
        return undefined;
      }
      if (item.route) {
        ctx.nav.goto(item.route);
      }
      if (item.action) {
        return item.action();
      }
      return undefined;
    }
  });
}

function registerTableRowRegion<T extends Row>(ctx: DosContext, options: TableOptions<T>, index: number, row: T, rect: Rect): void {
  ctx.mouse.register({
    id: "table:" + options.id + ":" + index,
    rect: rect,
    description: options.id + " row " + index,
    onHover: function () {
      if (options.onHover) {
        return options.onHover(index, row);
      }
      return undefined;
    },
    onClick: function () {
      if (options.onSelect) {
        return options.onSelect(index, row);
      }
      return undefined;
    }
  });
}

function registerClickRegion(ctx: DosContext, id: string, rect: Rect, onClick: () => void | Promise<void>): void {
  ctx.mouse.register({
    id: id,
    rect: rect,
    onClick: onClick
  });
}

function registerFocusRegion(
  ctx: DosContext,
  id: string,
  rect: Rect,
  description?: string,
  disabled?: boolean,
  onKey?: (event: DosKeyEvent) => void | Promise<void>
): void {
  ctx.focus.register({
    id: id,
    rect: rect,
    description: description,
    disabled: disabled,
    onKey: onKey
  });
}

function focusId(kind: string, id: string): string {
  return kind + ":" + id;
}

function createInputKeyHandler(options: InputOptions): (event: DosKeyEvent) => void | Promise<void> {
  return function (event) {
    if (!options.onChange || options.disabled) {
      return undefined;
    }
    var value = currentInputText(options);
    var next = value;
    if (event.name === "backspace") {
      next = value.slice(0, Math.max(0, value.length - 1));
    } else if (event.name === "delete") {
      next = "";
    } else {
      var input = printableInput(event);
      if (input === undefined || !acceptsInput(options.inputType, input, value)) {
        return undefined;
      }
      next = value + input;
    }
    return options.onChange(coerceInputValue(options.inputType, next));
  };
}

function createSelectKeyHandler(options: InputOptions & { options: ChoiceOption[] }): (event: DosKeyEvent) => void | Promise<void> {
  return function (event) {
    if (!options.onChange || options.disabled) {
      return undefined;
    }
    var direction = 0;
    if (event.name === "down" || event.name === "right" || event.name === "space" || event.name === "enter") {
      direction = 1;
    } else if (event.name === "up" || event.name === "left") {
      direction = -1;
    }
    if (!direction) {
      return undefined;
    }
    var choices = enabledOptions(options.options || []);
    if (choices.length === 0) {
      return undefined;
    }
    var index = optionIndex(choices, currentInputText(options));
    var next = index < 0 ? (direction > 0 ? 0 : choices.length - 1) : (index + direction + choices.length) % choices.length;
    return options.onChange(choices[next].value);
  };
}

function createCheckboxKeyHandler(options: InputOptions): (event: DosKeyEvent) => void | Promise<void> {
  return function (event) {
    if (!options.onChange || options.disabled) {
      return undefined;
    }
    if (event.name !== "space" && event.name !== "enter") {
      return undefined;
    }
    return options.onChange(!checkedInput(options));
  };
}

function formFieldValue(options: FormOptions, field: FormField): () => string | number | boolean {
  return function () {
    var rawValue =
      options.values && options.values[field.id] !== undefined
        ? options.values[field.id]
        : field.value !== undefined
          ? field.value
          : field.type === "checkbox"
            ? false
            : "";
    return normalizeFormValue(rawValue);
  };
}

function formFieldChange(options: FormOptions, field: FormField): (value: string | number | boolean) => void {
  return function (value) {
    var next = coerceFieldValue(field.type, value);
    if (options.values) {
      options.values[field.id] = next;
    }
    field.value = next as FormField["value"];
  };
}

function currentInputText(options: InputOptions): string {
  var value = options.getValue ? options.getValue() : options.value;
  return value === undefined || value === null ? "" : String(value);
}

function checkedInput(options: InputOptions): boolean {
  var value = options.getValue ? options.getValue() : options.value;
  return value === true || value === "true" || value === 1;
}

function printableInput(event: DosKeyEvent): string | undefined {
  if (event.ctrl || event.alt || event.meta) {
    return undefined;
  }
  if (event.name === "space") {
    return " ";
  }
  var key = event.key || event.name;
  if (!key || key === "Dead") {
    return undefined;
  }
  if (/^(backspace|delete|enter|esc|tab|up|down|left|right|home|end|pageup|pagedown)$/i.test(key)) {
    return undefined;
  }
  return visualWidth(key) > 0 ? key : undefined;
}

function acceptsInput(type: FormFieldType | undefined, input: string, current: string): boolean {
  if (type !== "number") {
    return input.indexOf("\r") < 0 && input.indexOf("\n") < 0;
  }
  if (/^[0-9]$/.test(input)) {
    return true;
  }
  if (input === "." && current.indexOf(".") < 0) {
    return true;
  }
  if ((input === "-" || input === "+") && current.length === 0) {
    return true;
  }
  return false;
}

function coerceInputValue(type: FormFieldType | undefined, value: string): string | number {
  if (type !== "number") {
    return value;
  }
  return coerceNumberLike(value);
}

function coerceFieldValue(type: FormFieldType | undefined, value: string | number | boolean): string | number | boolean {
  if (type === "number") {
    return coerceNumberLike(String(value));
  }
  return value;
}

function coerceNumberLike(value: string): string | number {
  if (value === "" || value === "-" || value === "+" || value === "." || value === "-." || value === "+.") {
    return value;
  }
  var number = Number(value);
  return isFinite(number) ? number : value;
}

function enabledOptions(options: ChoiceOption[]): ChoiceOption[] {
  var out: ChoiceOption[] = [];
  for (var i = 0; i < options.length; i += 1) {
    if (!options[i].disabled) {
      out.push(options[i]);
    }
  }
  return out;
}

function optionIndex(options: ChoiceOption[], value: string): number {
  for (var i = 0; i < options.length; i += 1) {
    if (options[i].value === value) {
      return i;
    }
  }
  return -1;
}

function defaultConfirmActions() {
  return [
    { id: "yes", label: "Yes", hotkey: "enter", primary: true },
    { id: "no", label: "No", hotkey: "esc" }
  ];
}

function fitColumns<T extends Row>(columns: Array<TableColumn<T>>, width: number): Array<TableColumn<T>> {
  var explicit = 0;
  var flexible = 0;
  for (var i = 0; i < columns.length; i += 1) {
    if (columns[i].width) {
      explicit += columns[i].width || 0;
    } else {
      flexible += 1;
    }
  }
  var gaps = Math.max(0, columns.length - 1);
  var remaining = Math.max(4, width - explicit - gaps);
  var flexWidth = flexible > 0 ? Math.max(4, Math.floor(remaining / flexible)) : 0;
  return columns.map(function (column) {
    return Object.assign({}, column, { width: column.width || flexWidth });
  });
}

function sortRows<T extends Row>(rows: T[], sortBy?: keyof T | string, direction: "asc" | "desc" = "asc"): T[] {
  var sorted = rows.slice();
  if (!sortBy) {
    return sorted;
  }
  sorted.sort(function (a, b) {
    var av = a[sortBy as keyof T];
    var bv = b[sortBy as keyof T];
    if (av === bv) {
      return 0;
    }
    if (av === undefined || av === null) {
      return direction === "asc" ? -1 : 1;
    }
    if (bv === undefined || bv === null) {
      return direction === "asc" ? 1 : -1;
    }
    var result = String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" });
    return direction === "asc" ? result : -result;
  });
  return sorted;
}

function findOption(options: ChoiceOption[], value: string): ChoiceOption | undefined {
  for (var i = 0; i < options.length; i += 1) {
    if (options[i].value === value) {
      return options[i];
    }
  }
  return undefined;
}

function normalizeFormValue(value: unknown): string | number | boolean {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value === undefined || value === null) {
    return "";
  }
  return String(value);
}

function maxLine(lines: string[]): number {
  var max = 0;
  for (var i = 0; i < lines.length; i += 1) {
    max = Math.max(max, visualWidth(lines[i]));
  }
  return max;
}

function centerRect(ctx: DosContext, rect: Partial<Rect> | undefined, width: number, height: number): Rect {
  var finalWidth = rect && rect.width ? rect.width : Math.min(ctx.screen.buffer.width - 2, width);
  var finalHeight = rect && rect.height ? rect.height : Math.min(ctx.screen.buffer.height - 2, height);
  return {
    x: rect && rect.x !== undefined ? rect.x : Math.max(0, Math.floor((ctx.screen.buffer.width - finalWidth) / 2)),
    y: rect && rect.y !== undefined ? rect.y : Math.max(0, Math.floor((ctx.screen.buffer.height - finalHeight) / 2)),
    width: finalWidth,
    height: finalHeight
  };
}

export type { DosUiApi };
