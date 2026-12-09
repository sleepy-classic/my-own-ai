// Render-compatible Node HTTP server for the static app and its existing API routes.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 10000;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

const routes = {
  'GET /api/auth/login': './api/auth/login.js',
  'GET /api/auth/callback': './api/auth/callback.js',
  'POST /api/auth/logout': './api/auth/logout.js',
  'POST /api/auth/handoff': './api/auth/handoff.js',
  'OPTIONS /api/auth/handoff': './api/auth/handoff.js',
  'POST /api/github': './api/github.js'
};

function send(res, status, body, type) {
  res.statusCode = status;
  res.setHeader('Content-Type', type || 'text/plain; charset=utf-8');
  res.end(body);
}

async function readBody(req) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return undefined;
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1024 * 1024) throw new Error('Request body too large');
  }
  if (!raw) return {};
  if (String(req.headers['content-type'] || '').includes('application/json')) {
    try { return JSON.parse(raw); } catch { throw new Error('Invalid JSON body'); }
  }
  return raw;
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  // Normalize trailing slashes so /api/auth/login and /api/auth/login/ resolve identically.
  let routePath = url.pathname;
  while (routePath.length > 1 && routePath.endsWith('/')) routePath = routePath.slice(0, -1);
  const route = routes[req.method + ' ' + routePath];
  if (routePath === '/api/auth/login') console.log('[auth-route] ' + req.method + ' ' + routePath + ' matched=' + Boolean(route));
  if (route) {
    try {
      req.body = await readBody(req);
      return require(route)(req, res);
    } catch (error) {
      return send(res, error.message === 'Request body too large' ? 413 : 400, error.message);
    }
  }
  if (url.pathname.startsWith('/api/')) return send(res, 404, 'Not found');
  if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, 'Method not allowed');

  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'Bad path'); }
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(ROOT, relative);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return send(res, 403, 'Forbidden');

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return send(res, 404, 'Not found');
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', path.extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600');
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer((req, res) => {
  handle(req, res).catch((error) => {
    if (!res.headersSent) send(res, 500, 'Internal server error');
    else res.destroy(error);
  });
}).listen(PORT, '0.0.0.0', () => {
  console.log('Classic AI listening on port ' + PORT);
});
