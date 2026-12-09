// Local preview: serves public/ and /api/config.js on http://localhost:3000
// Reads SUPABASE_URL and SUPABASE_ANON_KEY from .env if present (otherwise runs in local, browser-only mode).
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(join(root, '.env'))) for (const l of readFileSync(join(root, '.env'), 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2] }
const config = createRequire(import.meta.url)('../api/config.js');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };
createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (path === '/api/config.js' || path === '/api/config') return config(req, res);
  const file = join(root, 'public', path === '/' || /^\/admin\/?$/.test(path) ? 'index.html' : path);
  if (!file.startsWith(join(root, 'public')) || !existsSync(file)) { res.statusCode = 404; return res.end('Not found') }
  res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream'); res.end(readFileSync(file));
}).listen(process.env.PORT || 3000, () => console.log('Magnetize Studios on http://localhost:' + (process.env.PORT || 3000)));
