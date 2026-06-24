// A tiny zero-dependency dev server.
//
// Browsers can't run TypeScript, so when a ".ts" file is requested we strip
// the types on the fly with Node's built-in transformer and serve the result
// as JavaScript. Import specifiers in our code end in ".ts" too, so we serve
// those with a JS content-type — the browser doesn't care about the extension,
// only the MIME type. This keeps the dev loop dependency-free.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, normalize, extname } from "node:path";
import { stripTypeScriptTypes } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", ".."); // repo root, so "src/core/..." resolves

const PORT = Number(process.env.PORT ?? 5173);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".ts": "text/javascript; charset=utf-8",
};

const server = createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent((req.url ?? "/").split("?")[0]!);
    // Redirect the bare root to the real file path so that the relative asset
    // URLs in index.html ("./style.css", "./app.ts") resolve correctly.
    if (urlPath === "/") {
      res.writeHead(302, { Location: "/src/wrappers/web/index.html" }).end();
      return;
    }

    const filePath = normalize(join(root, urlPath));
    if (!filePath.startsWith(root)) {
      res.writeHead(403).end("Forbidden");
      return;
    }

    const ext = extname(filePath);
    let body: string | Buffer = await readFile(filePath);

    if (ext === ".ts") {
      // Strip types so the browser gets plain JS.
      body = stripTypeScriptTypes(body.toString("utf8"), { mode: "strip" });
    }

    res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
    res.end(body);
  } catch (err) {
    res.writeHead(404).end(`Not found: ${(err as Error).message}`);
  }
});

server.listen(PORT, () => {
  console.log(`Math Notes web wrapper → http://localhost:${PORT}`);
});
