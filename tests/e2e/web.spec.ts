import { expect, test, type Locator } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import http from "node:http";

let server: ChildProcess | undefined;

test.beforeAll(async () => {
  server = spawn(process.execPath, ["scripts/serve-static.mjs", "examples/admin/dist/web", "4173"], {
    cwd: process.cwd(),
    stdio: "ignore"
  });
  await waitForServer("http://127.0.0.1:4173");
});

test.afterAll(() => {
  if (server && !server.killed) {
    server.kill();
  }
});

test("renders DOSUI app in browser", async ({ page }) => {
  await page.goto("/");
  const pre = page.locator("pre");
  await expect(pre).toBeVisible();
  await expect(pre).toContainText("DOSUI Customer Console");
  await expect(pre).toHaveCSS("cursor", "none");
});

test("hooked mouse renders a glowing DOS cell cursor", async ({ page }) => {
  await page.goto("/");
  const pre = page.locator("pre");
  const cursor = page.locator('[data-dosui-cursor="cell"]');
  const cell = await cellPoint(pre, 10, 8);
  await page.mouse.move(cell.x, cell.y);
  await expect(cursor).toBeVisible();
  await expect(pre).toHaveCSS("cursor", "none");
  const box = await cursor.boundingBox();
  if (!box) {
    throw new Error("DOS cell cursor bounding box was not available");
  }
  expect(box.width).toBeGreaterThan(0);
  expect(box.height).toBeGreaterThan(0);
});

test("CRT renders corner glass warp without duplicate screens", async ({ page }) => {
  await page.goto("/");
  const layer = page.locator('[data-dosui-crt-glass="corner-warp"]');
  await expect(layer).toBeVisible();
  await expect(page.locator("pre")).toHaveCount(1);
  const preFilter = await page.locator("pre").evaluate(function (element) {
    return getComputedStyle(element as HTMLElement).filter || (element as HTMLElement).style.filter;
  });
  expect(preFilter).toContain("url");
  const clipPath = await page.locator('[data-dosui-viewport="crt"]').evaluate(function (element) {
    return getComputedStyle(element as HTMLElement).clipPath || (element as HTMLElement).style.clipPath;
  });
  expect(clipPath === "none" || clipPath === "").toBe(true);
  const box = await layer.boundingBox();
  if (!box) {
    throw new Error("CRT glass layer bounding box was not available");
  }
  expect(box.width).toBeGreaterThan(0);
  expect(box.height).toBeGreaterThan(0);
});

test("serves a self-contained Linux TUI launcher", async ({ request }) => {
  const response = await request.get("/tui.sh");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("text/plain");
  const body = await response.text();
  expect(body).toContain("#!/usr/bin/env bash");
  expect(body).toContain("DOSUI TUI requires Node.js 20 or newer.");
  expect(body).toContain("tui-entry.mjs");
  expect(body).toContain("/dev/tty");
  expect(body).toContain("__DOSUI_TUI_BUNDLE_9f79b50e__");
});

test("high-resolution viewports use a merged 540p surface", async ({ page }) => {
  await page.goto("/");
  const surface = page.locator('[data-dosui-surface="screen"]');
  await expect(surface).toHaveAttribute("data-dosui-target-height", "540");
  const viewport = page.viewportSize();
  if (viewport && viewport.width > 960 && viewport.height > 540) {
    await expect(surface).toHaveAttribute("data-dosui-pixel-merge", "540p");
    const height = await surface.evaluate(function (element) {
      return (element as HTMLElement).style.height;
    });
    expect(height).toBe("540px");
  } else {
    await expect(surface).toHaveAttribute("data-dosui-pixel-merge", "native");
  }
});

test("mobile viewport keeps the character screen visible", async ({ page }) => {
  await page.goto("/");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("pre")).toBeVisible();
  await expect(page.locator("pre")).toContainText("Customer");
});

test("tab cycles focus areas in the sample", async ({ page }) => {
  await page.goto("/");
  const pre = page.locator("pre");
  await expect(pre).toContainText("Tab focus: Menu");
  await page.keyboard.press("Tab");
  await expect(pre).toContainText("Tab focus: Tabs");
  await page.keyboard.press("Tab");
  await expect(pre).toContainText("Tab focus: customer-search");
  await page.keyboard.press("Tab");
  await expect(pre).toContainText("Tab focus: Customer Query");
});

test("mouse click selects a table row", async ({ page }) => {
  await page.goto("/");
  const pre = page.locator("pre");
  await expect(pre).toContainText("Customer Query");
  const cell = await cellPoint(pre, 5, 8);
  await page.mouse.click(cell.x, cell.y);
  await expect(pre).toContainText("DOSUI Customer Editor");
});

test("sample editor accepts focused keyboard edits", async ({ page }) => {
  await page.goto("/");
  const pre = page.locator("pre");
  const cell = await cellPoint(pre, 5, 8);
  await page.mouse.click(cell.x, cell.y);
  await expect(pre).toContainText("DOSUI Customer Editor");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(pre).toContainText("Tab focus: name");
  await page.keyboard.press("X");
  await expect(pre).toContainText("Alpha ManufacturingX");
});

async function waitForServer(url: string): Promise<void> {
  var started = Date.now();
  while (Date.now() - started < 10000) {
    if (await canConnect(url)) {
      return;
    }
    await new Promise(function (resolve) {
      setTimeout(resolve, 150);
    });
  }
  throw new Error("Timed out waiting for " + url);
}

function canConnect(url: string): Promise<boolean> {
  return new Promise(function (resolve) {
    var req = http.get(url, function (res) {
      res.resume();
      resolve((res.statusCode || 0) >= 200 && (res.statusCode || 0) < 500);
    });
    req.on("error", function () {
      resolve(false);
    });
    req.setTimeout(1000, function () {
      req.destroy();
      resolve(false);
    });
  });
}

async function cellPoint(locator: Locator, x: number, y: number) {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("pre bounding box was not available");
  }
  const size = await locator.evaluate(function (element) {
    const lines = (element as HTMLElement).innerText.split(/\n/g);
    return { cols: lines[0] ? lines[0].length : 1, rows: lines.length || 1 };
  });
  return {
    x: box.x + ((x + 0.5) * box.width) / size.cols,
    y: box.y + ((y + 0.5) * box.height) / size.rows
  };
}
