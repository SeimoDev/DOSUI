import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] || "examples/admin/dist/web");
const port = Number(process.argv[3] || 4173);

createServer((req, res) => {
  const url = req.url ? req.url.split("?")[0] : "/";
  const file = path.join(root, url === "/" ? "index.html" : decodeURIComponent(url));
  if (!file.startsWith(root) || !existsSync(file)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const ext = path.extname(file);
  const type = ext === ".html" ? "text/html" : ext === ".js" ? "application/javascript" : "text/plain";
  res.writeHead(200, { "Content-Type": type + "; charset=utf-8" });
  res.end(readFileSync(file));
}).listen(port, () => {
  console.log(`Serving ${root} at http://127.0.0.1:${port}`);
});

