import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cac } from "cac";
import { build as esbuild } from "esbuild";
import { transformFile } from "@swc/core";

export type BuildTarget = "web" | "legacy-web" | "tui";
export type DevTarget = "web" | "tui";

export interface CliOptions {
  entry?: string;
  target?: BuildTarget | DevTarget;
  outDir?: string;
  host?: string;
  port?: number | string;
  cwd?: string;
}

export function runCli(argv = process.argv): void {
  var cli = cac("dosui");

  cli
    .command("init [dir]", "Create a DOSUI application scaffold")
    .option("--force", "Overwrite existing files")
    .action(function (dir: string | undefined, options: { force?: boolean }) {
      initProject(path.resolve(process.cwd(), dir || "."), Boolean(options.force));
    });

  cli
    .command("dev [host] [port]", "Run a DOSUI app in development mode")
    .option("--target <target>", "web or tui", { default: "web" })
    .option("--entry <entry>", "Application entry file", { default: "src/app.ts" })
    .option("--host <host>", "Web dev server host")
    .option("--port <port>", "Web dev server port")
    .option("--cwd <cwd>", "Application working directory")
    .action(function (hostArg: string | undefined, portArg: string | undefined, options: CliOptions) {
      dev(applyDevPositionals(hostArg, portArg, options)).catch(handleError);
    });

  cli
    .command("build", "Build a DOSUI app")
    .option("--target <target>", "web, legacy-web, or tui", { default: "web" })
    .option("--entry <entry>", "Application entry file", { default: "src/app.ts" })
    .option("--outDir <outDir>", "Output directory", { default: "dist" })
    .option("--cwd <cwd>", "Application working directory")
    .action(function (options: CliOptions) {
      build(options).catch(handleError);
    });

  cli.help();
  cli.version("0.3.0");
  var normalizedArgv = argv.length >= 2 && /node(\.exe)?$/i.test(path.basename(argv[0])) ? argv : ["node", "dosui"].concat(argv);
  cli.parse(normalizedArgv);
}

export async function dev(options: CliOptions): Promise<void> {
  var target = (options.target || "web") as DevTarget;
  var cwd = resolveCwd(options);
  if (target === "tui") {
    var tuiWrapper = writeWrapper({
      cwd: cwd,
      entry: resolveEntry(cwd, options.entry),
      target: "tui",
      outDir: path.resolve(cwd, ".dosui", "tmp")
    });
    await runCommand("pnpm", ["exec", "tsx", tuiWrapper], { stdio: "inherit" });
    return;
  }
  var serverOptions = resolveDevServerOptions(options);
  var outDir = path.resolve(cwd, ".dosui", "dev");
  await build({
    entry: options.entry,
    target: "web",
    outDir: outDir,
    cwd: cwd
  });
  serveStatic(path.join(outDir, "web"), serverOptions.port, serverOptions.host);
}

export async function build(options: CliOptions): Promise<void> {
  var target = (options.target || "web") as BuildTarget;
  var cwd = resolveCwd(options);
  var outDir = path.resolve(cwd, options.outDir || "dist", target === "legacy-web" ? "legacy-web" : target);
  var entry = resolveEntry(cwd, options.entry);
  mkdirSync(outDir, { recursive: true });
  var wrapper = writeWrapper({
    cwd: cwd,
    entry: entry,
    target: target,
    outDir: path.resolve(cwd, ".dosui", "tmp")
  });
  if (target === "tui") {
    await bundleApp(wrapper, path.join(outDir, "tui-entry.js"), target);
    console.log("DOSUI TUI bundle written to " + outDir);
    return;
  }
  var legacy = target === "legacy-web";
  await bundleApp(wrapper, path.join(outDir, legacy ? "legacy-web-entry.global.js" : "web-entry.js"), target);
  await writeTuiLauncher(cwd, entry, outDir);
  writeFileSync(path.join(outDir, "index.html"), createHtml(legacy), "utf8");
  console.log("DOSUI " + target + " bundle written to " + outDir);
}

export function initProject(projectDir: string, force = false): void {
  mkdirSync(projectDir, { recursive: true });
  mkdirSync(path.join(projectDir, "src"), { recursive: true });
  writeNew(path.join(projectDir, "package.json"), initPackageJson(), force);
  writeNew(path.join(projectDir, "dosui.config.ts"), initConfig(), force);
  writeNew(path.join(projectDir, "src", "app.ts"), initApp(), force);
  writeNew(path.join(projectDir, "README.md"), initReadme(), force);
  console.log("DOSUI project initialized in " + projectDir);
}

function writeWrapper(options: { cwd: string; entry: string; target: BuildTarget | DevTarget; outDir: string }): string {
  mkdirSync(options.outDir, { recursive: true });
  var config = findConfig(options.cwd);
  var wrapper = path.join(options.outDir, options.target + "-entry.ts");
  var entryImport = toImportPath(options.outDir, options.entry);
  var configImport = config ? toImportPath(options.outDir, config) : undefined;
  var configLine = configImport ? 'import config from "' + configImport + '";' : "const config = undefined;";
  var source: string;
  if (options.target === "tui") {
    source =
      'import { runTui } from "@dosui/tui";\n' +
      'import app from "' +
      entryImport +
      '";\n' +
      configLine +
      "\nrunTui(app, { config });\n";
  } else {
    source =
      (options.target === "legacy-web" ? 'import "core-js/stable";\n' : "") +
      'import { runWeb } from "@dosui/web";\n' +
      'import app from "' +
      entryImport +
      '";\n' +
      configLine +
      '\nrunWeb(app, { root: "#app", config, termux: config && config.targets && config.targets.web && config.targets.web.termux });\n';
  }
  writeFileSync(wrapper, source, "utf8");
  return wrapper;
}

function resolveCwd(options: CliOptions): string {
  return path.resolve(process.cwd(), options.cwd || ".");
}

export function applyDevPositionals(hostArg: string | undefined, portArg: string | undefined, options: CliOptions): CliOptions {
  var next = Object.assign({}, options);
  if (hostArg) {
    if (isPortValue(hostArg) && !next.port && !portArg) {
      next.port = hostArg;
    } else if (!next.host) {
      next.host = hostArg;
    }
  }
  if (portArg && !next.port) {
    next.port = portArg;
  }
  return next;
}

export function resolveDevServerOptions(options: CliOptions): { host: string; port: number } {
  var host = toUsableString(options.host) || readEnvValue("npm_config_host") || readEnvValue("DOSUI_HOST") || "127.0.0.1";
  var portValue =
    toUsableString(options.port) || readEnvValue("npm_config_port") || readEnvValue("DOSUI_PORT") || readEnvValue("PORT") || "5173";
  var port = Number(portValue);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error("Invalid dev server port: " + portValue);
  }
  return { host: host, port: port };
}

function readEnvValue(name: string): string | undefined {
  return toUsableString(process.env[name]);
}

function toUsableString(value: unknown): string | undefined {
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value !== "string") {
    return undefined;
  }
  var trimmed = value.trim();
  if (!trimmed || trimmed === "true" || trimmed === "false") {
    return undefined;
  }
  return trimmed;
}

function isPortValue(value: string): boolean {
  return /^\d+$/.test(value);
}

function resolveEntry(cwd: string, entry?: string): string {
  var file = path.resolve(cwd, entry || "src/app.ts");
  if (!existsSync(file)) {
    throw new Error("Entry file does not exist: " + file);
  }
  return file;
}

function findConfig(cwd: string): string | undefined {
  var candidates = ["dosui.config.ts", "dosui.config.js", "dosui.config.mjs"];
  for (var i = 0; i < candidates.length; i += 1) {
    var file = path.join(cwd, candidates[i]);
    if (existsSync(file)) {
      return file;
    }
  }
  return undefined;
}

function toImportPath(fromDir: string, absoluteFile: string): string {
  var rel = path.relative(fromDir, absoluteFile).replace(/\\/g, "/");
  if (!rel.startsWith(".")) {
    rel = "./" + rel;
  }
  return rel.replace(/\.(ts|tsx|js|mjs|cjs)$/i, "");
}

function runCommand(command: string, args: string[], options?: { stdio?: "inherit" | "pipe" }): Promise<void> {
  return new Promise(function (resolve, reject) {
    var child = spawn(command, args, {
      cwd: process.cwd(),
      stdio: options && options.stdio ? options.stdio : "inherit",
      shell: process.platform === "win32"
    });
    child.on("exit", function (code) {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(command + " " + args.join(" ") + " exited with code " + code));
      }
    });
    child.on("error", reject);
  });
}

async function bundleApp(entry: string, outfile: string, target: BuildTarget): Promise<void> {
  var legacy = target === "legacy-web";
  var tempOutfile = legacy ? outfile.replace(/\.global\.js$/, ".modern.js") : outfile;
  await esbuild({
    entryPoints: [entry],
    outfile: tempOutfile,
    bundle: true,
    platform: target === "tui" ? "node" : "browser",
    format: legacy ? "iife" : "esm",
    globalName: legacy ? "DOSUIApp" : undefined,
    target: legacy ? "es2017" : target === "tui" ? "node20" : "es2020",
    sourcemap: true,
    legalComments: "none",
    logLevel: legacy ? "silent" : "info",
    nodePaths: [path.resolve(process.cwd(), "node_modules"), path.resolve(path.dirname(entry), "..", "..", "node_modules")]
  });
  if (legacy) {
    var transformed = await transformFile(tempOutfile, {
      filename: path.basename(outfile),
      sourceMaps: true,
      jsc: {
        target: "es5",
        parser: {
          syntax: "ecmascript"
        }
      }
    });
    writeFileSync(outfile, transformed.code, "utf8");
    if (transformed.map) {
      writeFileSync(outfile + ".map", transformed.map, "utf8");
    }
    removeIfExists(tempOutfile);
    removeIfExists(tempOutfile + ".map");
    console.log("Legacy ES5 bundle written to " + outfile);
  }
}

async function writeTuiLauncher(cwd: string, entry: string, outDir: string): Promise<void> {
  var tmpDir = path.resolve(cwd, ".dosui", "tmp");
  var wrapper = writeWrapper({
    cwd: cwd,
    entry: entry,
    target: "tui",
    outDir: tmpDir
  });
  var bundleFile = path.join(tmpDir, "site-tui-entry.js");
  await bundleApp(wrapper, bundleFile, "tui");
  var bundle = readFileSync(bundleFile, "utf8").replace(/\r\n/g, "\n");
  bundle = bundle.replace(/\n\/\/# sourceMappingURL=.*(?:\n)?$/g, "\n");
  var launcherFile = path.join(outDir, "tui.sh");
  writeFileSync(launcherFile, createTuiShellScript(bundle), "utf8");
  chmodSync(launcherFile, 0o755);
  removeIfExists(bundleFile);
  removeIfExists(bundleFile + ".map");
}

function createTuiShellScript(bundle: string): string {
  var delimiter = "__DOSUI_TUI_BUNDLE_9f79b50e__";
  if (bundle.indexOf(delimiter) >= 0) {
    throw new Error("Unable to generate tui.sh because the bundle contains the heredoc delimiter.");
  }
  return (
    "#!/usr/bin/env bash\n" +
    "set -euo pipefail\n\n" +
    'NODE_BIN="${DOSUI_NODE:-node}"\n' +
    'if ! command -v "$NODE_BIN" >/dev/null 2>&1; then\n' +
    '  echo "DOSUI TUI requires Node.js 20 or newer." >&2\n' +
    "  exit 1\n" +
    "fi\n\n" +
    "NODE_MAJOR=\"$($NODE_BIN -p 'Number(process.versions.node.split(\".\")[0])' 2>/dev/null || echo 0)\"\n" +
    'if [ "${NODE_MAJOR:-0}" -lt 20 ]; then\n' +
    '  echo "DOSUI TUI requires Node.js 20 or newer. Current: $($NODE_BIN -v 2>/dev/null || echo unknown)" >&2\n' +
    "  exit 1\n" +
    "fi\n\n" +
    'TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/dosui-tui.XXXXXX")"\n' +
    'cleanup() { rm -rf "$TMP_DIR"; }\n' +
    "trap cleanup EXIT INT TERM\n" +
    'BUNDLE="$TMP_DIR/tui-entry.mjs"\n' +
    'cat > "$BUNDLE" <<\'' +
    delimiter +
    "'\n" +
    bundle +
    "\n" +
    delimiter +
    "\n\n" +
    "if [ -r /dev/tty ]; then\n" +
    '  "$NODE_BIN" "$BUNDLE" "$@" < /dev/tty\n' +
    "else\n" +
    '  "$NODE_BIN" "$BUNDLE" "$@"\n' +
    "fi\n"
  );
}

function removeIfExists(file: string): void {
  if (existsSync(file)) {
    unlinkSync(file);
  }
}

function serveStatic(root: string, port: number, host: string): void {
  var resolvedRoot = path.resolve(root);
  listenStatic(resolvedRoot, port, host, 20);
}

function listenStatic(root: string, port: number, host: string, attemptsLeft: number): void {
  var server = createServer(function (req, res) {
    var url = req.url ? req.url.split("?")[0] : "/";
    var file = path.resolve(root, url === "/" ? "index.html" : decodeURIComponent(url).replace(/^\/+/, ""));
    if (!file.startsWith(root)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    if (!existsSync(file)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    var ext = path.extname(file);
    var type = ext === ".html" ? "text/html" : ext === ".js" ? "application/javascript" : "text/plain";
    res.writeHead(200, { "Content-Type": type + "; charset=utf-8" });
    res.end(readFileSync(file));
  });
  server.on("error", function (error: NodeJS.ErrnoException) {
    if (error.code === "EADDRINUSE" && attemptsLeft > 1) {
      var nextPort = port + 1;
      console.warn("Port " + port + " is already in use on " + host + ", trying " + nextPort + "...");
      listenStatic(root, nextPort, host, attemptsLeft - 1);
      return;
    }
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(port, host, function () {
    var address = server.address();
    var actualPort = typeof address === "object" && address ? address.port : port;
    console.log("DOSUI web dev server: http://" + formatHostForUrl(host) + ":" + actualPort);
  });
}

function formatHostForUrl(host: string): string {
  if (host.indexOf(":") >= 0 && host.charAt(0) !== "[") {
    return "[" + host + "]";
  }
  return host;
}

function createHtml(legacy: boolean): string {
  var script = legacy
    ? '<script src="./legacy-web-entry.global.js"></script>'
    : '<script type="module" src="./web-entry.js"></script>';
  return (
    '<!doctype html>\n<html><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    "<title>DOSUI App</title>" +
    '<style>html,body,#app{margin:0;width:100%;height:100%;background:#000;color:#d9ffd9;overflow:hidden}</style>' +
    "</head><body><div id=\"app\"></div>" +
    script +
    "</body></html>\n"
  );
}

function writeNew(file: string, content: string, force: boolean): void {
  if (existsSync(file) && !force) {
    throw new Error("File already exists: " + file + " (use --force to overwrite)");
  }
  writeFileSync(file, content, "utf8");
}

function initPackageJson(): string {
  return JSON.stringify(
    {
      name: "dosui-app",
      private: true,
      type: "module",
      scripts: {
        dev: "dosui dev --target web --entry src/app.ts",
        "dev:tui": "dosui dev --target tui --entry src/app.ts",
        build: "dosui build --target web --entry src/app.ts",
        "build:legacy": "dosui build --target legacy-web --entry src/app.ts",
        "build:tui": "dosui build --target tui --entry src/app.ts"
      },
      dependencies: {
        "@dosui/core": "^0.3.0",
        "@dosui/web": "^0.3.0",
        "@dosui/tui": "^0.3.0",
        "@dosui/widgets": "^0.3.0",
        "@dosui/cli": "^0.3.0"
      }
    },
    null,
    2
  );
}

function initConfig(): string {
  return (
    'import { defineConfig } from "@dosui/core";\n\n' +
    "export default defineConfig({\n" +
    "  theme: {\n" +
    '    primary: "#00ff66",\n' +
    '    accent: "#36a3ff"\n' +
    "  },\n" +
    "  screen: {\n" +
    "    width: 80,\n" +
    "    height: 25,\n" +
    '    boxStyle: "single"\n' +
    "  },\n" +
    "  targets: {\n" +
    "    web: {\n" +
    "      termux: true,\n" +
    "      pixelMerge: { enabled: true, targetHeight: 540 }\n" +
    "    }\n" +
    "  },\n" +
    "  legacy: { ie11: true, polyfills: true, es5: true }\n" +
    "});\n"
  );
}

function initApp(): string {
  return (
    'import { defineApp, defineRoute } from "@dosui/core";\n\n' +
    "export default defineApp({\n" +
    "  routes: {\n" +
    "    home: defineRoute(function (ctx) {\n" +
    '      ctx.screen.title("DOSUI");\n' +
    '      ctx.screen.print("Hello DOSUI", { x: 2, y: 3, fg: "primary" });\n' +
    '      ctx.screen.status("F1 menu  Ctrl+S save");\n' +
    "    })\n" +
    "  }\n" +
    "});\n"
  );
}

function initReadme(): string {
  return "# DOSUI App\n\nRun `pnpm dev` for Web or `pnpm dev:tui` for terminal TUI.\n\nUse `pnpm dev -- --host 0.0.0.0 --port 5174` to bind the Web dev server to a custom host or port.\n";
}

function handleError(error: unknown): void {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
