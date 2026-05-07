import { afterEach, describe, expect, test } from "vitest";
import { applyDevPositionals, resolveDevServerOptions } from "../src/index";

var envKeys = ["npm_config_host", "npm_config_port", "DOSUI_HOST", "DOSUI_PORT", "PORT"];
var originalEnv: Record<string, string | undefined> = {};

for (var i = 0; i < envKeys.length; i += 1) {
  originalEnv[envKeys[i]] = process.env[envKeys[i]];
}

afterEach(function () {
  for (var i = 0; i < envKeys.length; i += 1) {
    var key = envKeys[i];
    if (originalEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalEnv[key];
    }
  }
});

describe("dev server options", function () {
  test("uses explicit host and port options", function () {
    expect(resolveDevServerOptions({ host: "0.0.0.0", port: "5180" })).toEqual({
      host: "0.0.0.0",
      port: 5180
    });
  });

  test("accepts npm-forwarded positional host and port values", function () {
    expect(applyDevPositionals("0.0.0.0", "5181", {})).toEqual({
      host: "0.0.0.0",
      port: "5181"
    });
    expect(applyDevPositionals("5182", undefined, {})).toEqual({ port: "5182" });
  });

  test("uses npm config environment values when npm consumes flags", function () {
    process.env.npm_config_host = "0.0.0.0";
    process.env.npm_config_port = "5183";
    expect(resolveDevServerOptions({})).toEqual({ host: "0.0.0.0", port: 5183 });
  });

  test("ignores boolean npm config placeholders and validates ports", function () {
    process.env.npm_config_host = "true";
    process.env.npm_config_port = "false";
    expect(resolveDevServerOptions({})).toEqual({ host: "127.0.0.1", port: 5173 });
    expect(function () {
      resolveDevServerOptions({ port: "bad" });
    }).toThrow("Invalid dev server port: bad");
  });
});
