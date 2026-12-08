/**
 * Preview server: serves the exported web build and proxies API calls to the
 * NestJS API. This is how you run the app in a browser (or a sandbox preview)
 * without CORS or localhost headaches — the app calls same-origin paths.
 *
 *   npm run build:web && node server.mjs
 *
 * API_PORT (default 3001) target, PORT (default 4000) listen port.
 */
import { createServer, request as httpRequest } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.PORT ?? 4000);
const API_PORT = Number(process.env.API_PORT ?? 3001);
const ROOT = join(process.cwd(), 'web-build');

const API_PREFIXES = ['/plans', '/recipes', '/ingredients', '/health', '/auth', '/households', '/ai', '/pantry', '/grocery', '/billing'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

function proxy(req, res) {
  const upstream = httpRequest(
    { host: '127.0.0.1', port: API_PORT, path: req.url, method: req.method, headers: req.headers },
    (upRes) => {
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    },
  );
  upstream.on('error', (err) => {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        message: `API not reachable on port ${API_PORT}. Start it with: npm run api:dev`,
        detail: err.message,
      }),
    );
  });
  req.pipe(upstream);
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let filePath = join(ROOT, normalize(urlPath).replace(/^(\.\.[/\\])+/, ''));

  if (urlPath === '/' || !existsSync(filePath) || statSync(filePath).isDirectory()) {
    // A missing file (stale hashed asset after a rebuild) must 404, not come
    // back as index.html with a 200, or images silently render blank.
    if (extname(urlPath) && urlPath !== '/') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    // SPA fallback for app routes
    filePath = join(ROOT, 'index.html');
  }
  if (!existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found. Run `npm run build:web` first.');
    return;
  }

  res.writeHead(200, {
    'Content-Type': MIME[extname(filePath)] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  createReadStream(filePath).pipe(res);
}

createServer((req, res) => {
  const isApi = API_PREFIXES.some(
    (p) => req.url === p || req.url?.startsWith(`${p}/`) || req.url?.startsWith(`${p}?`),
  );
  if (isApi) proxy(req, res);
  else serveStatic(req, res);
}).listen(PORT, '0.0.0.0', () => {
  console.log(`Tiffin Logic app: http://0.0.0.0:${PORT}`);
  console.log(`  static: ${ROOT}`);
  console.log(`  API proxy → http://127.0.0.1:${API_PORT}`);
});
