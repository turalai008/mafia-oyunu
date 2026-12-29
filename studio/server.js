// Rəsm studiyası: şeyderlərlə çəkilən kadrları public/art qovluğuna yazır. Yalnız lokal.
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(DIR, '..', 'public', 'art');
const PORT = Number(process.env.PORT ?? 3100);
http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  try {
    if (req.method === 'POST') {
      const name = pathname.slice(1);
      if (!/^[a-z0-9-]+\.jpg$/.test(name) || req.headers.origin !== `http://localhost:${PORT}`) { res.writeHead(400).end(); return; }
      const parts = []; for await (const c of req) parts.push(c);
      await writeFile(path.join(OUT, name), Buffer.concat(parts));
      res.end('ok'); return;
    }
    const file = path.join(DIR, path.normalize(pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(DIR + path.sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' }[path.extname(file)] ?? 'text/plain', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404).end(); }
}).listen(PORT, '127.0.0.1', () => console.log(`Studiya: http://localhost:${PORT}`));
