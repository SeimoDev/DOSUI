import { expect, test } from "@playwright/test";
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
});

test("mobile viewport keeps the character screen visible", async ({ page }) => {
  await page.goto("/");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("pre")).toBeVisible();
  await expect(page.locator("pre")).toContainText("Customer");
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
