import { build } from '../scripts/build.js';
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Development-only file server. No application backend is required.
const project = fileURLToPath(new URL('../', import.meta.url));
const development = !process.argv.includes('--dist');
if (development) await build();
const root = await realpath(resolve(project, 'dist'));
const port = Number(process.env.PORT || 5173);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.otf': 'font/otf' };
const allowed = (path) => path === root || path.startsWith(root + sep);

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }); res.end('Method not allowed'); return;
  }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    // Serve only the application's public files, never repository metadata or tools.
    if (pathname !== '/' && pathname !== '/index.html' && pathname !== '/main.js' && pathname !== '/style.css' && pathname !== '/favicon.ico' && !/^\/assets\/icons\/[a-zA-Z0-9-]+\.(svg|png|ico)$/.test(pathname) && !/^\/tasks\//.test(pathname) && !/^\/assets\/fonts\/[a-zA-Z0-9-]+\.otf$/.test(pathname)) {
      res.writeHead(404); res.end('Not found'); return;
    }
    if (development && ['/', '/index.html'].includes(pathname)) await build();
    const entry = pathname === '/' ? '/index.html' : pathname;
    const candidate = resolve(root, '.' + entry);
    if (!allowed(candidate)) { res.writeHead(403); res.end('Forbidden'); return; }
    const file = await realpath(candidate);
    if (!allowed(file) || !(await stat(file)).isFile()) { res.writeHead(404); res.end('Not found'); return; }
    const content = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Content-Length': content.length });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    res.writeHead(error instanceof URIError ? 400 : ['ENOENT', 'ENOTDIR'].includes(error.code) ? 404 : 500);
    res.end('Unable to serve file');
  }
});
server.on('error', (error) => { console.error(`Не удалось запустить сервер: ${error.message}`); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`Обиняки: http://127.0.0.1:${server.address().port} (${root})`));
