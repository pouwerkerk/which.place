// A plain static host for the built site: directory indexes, gzip for text,
// a short cache lifetime and 404.html, like GitHub Pages serves it.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".woff2": "font/woff2",
};
const compressible = /^(text|application\/(json|xml)|image\/svg)/;

export async function resolveFile(root, pathname) {
  let file = join(root, normalize(decodeURIComponent(pathname)));
  if (!file.startsWith(root)) return null;
  try {
    if ((await stat(file)).isDirectory()) {
      // Hosts redirect a directory to its trailing slash before serving it.
      if (!pathname.endsWith("/")) return { redirect: pathname + "/" };
      file = join(file, "index.html");
    }
    return { file, body: await readFile(file) };
  } catch {
    return null;
  }
}

export async function serve(root, port = 0) {
  const cache = new Map();
  const server = createServer(async (request, response) => {
    const { pathname, search } = new URL(request.url, "http://localhost");
    let found = await resolveFile(root, pathname);
    if (found?.redirect) {
      response.writeHead(301, { Location: found.redirect + search });
      return response.end();
    }
    const status = found ? 200 : 404;
    found ??= await resolveFile(root, "/404.html");
    if (!found) {
      response.writeHead(404);
      return response.end("Not found");
    }
    const type = types[extname(found.file)] ?? "application/octet-stream";
    const headers = { "Content-Type": type, "Cache-Control": "max-age=600" };
    let { body } = found;
    if (
      compressible.test(type) &&
      /\bgzip\b/.test(request.headers["accept-encoding"] ?? "")
    ) {
      if (!cache.has(found.file)) cache.set(found.file, gzipSync(body));
      body = cache.get(found.file);
      headers["Content-Encoding"] = "gzip";
    }
    response.writeHead(status, { ...headers, "Content-Length": body.length });
    response.end(body);
  });
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  return {
    url: "http://127.0.0.1:" + server.address().port,
    close: () => new Promise((done) => server.close(done)),
  };
}
