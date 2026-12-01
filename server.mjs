import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const types = {
  "index.html": "text/html; charset=utf-8",
  "app.css": "text/css; charset=utf-8",
  "app.js": "text/javascript; charset=utf-8",
  "face-id.js": "text/javascript; charset=utf-8",
  "sw.js": "text/javascript; charset=utf-8",
  "manifest.webmanifest": "application/manifest+json",
  "icon-192.png": "image/png",
  "icon-512.png": "image/png",
  "icon-maskable.png": "image/png",
};

const port = Number(process.argv[2] ?? 4173);
const host = "127.0.0.1";
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  const file = pathname === "/" ? "index.html" : pathname.slice(1);

  if (!Object.hasOwn(types, file)) {
    response.writeHead(404).end();
    return;
  }

  try {
    const content = await readFile(new URL(`./dist/${file}`, import.meta.url));
    response.writeHead(200, {
      "Content-Type": types[file],
      "Cache-Control": "no-cache",
    });
    response.end(content);
  } catch (error) {
    response.writeHead(error.code === "ENOENT" ? 404 : 500).end();
  }
});

server.listen(port, host, () => {
  console.log(`Soma em http://${host}:${server.address().port}/`);
});
