// Tiny stand-in for Supabase's API gateway: /auth/v1 -> Auth, /rest/v1 -> PostgREST. Local stack only.
import http from 'node:http';
import fs from 'node:fs';
const tplDir = new URL('./templates/', import.meta.url);
const routes = [['/auth/v1', 9999], ['/rest/v1', 3001]];
http.createServer((req, res) => {
  if (req.url.startsWith('/templates/')) {
    const name = req.url.slice('/templates/'.length).replace(/[^a-z.]/g, '');
    try { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(fs.readFileSync(new URL(name, tplDir))); }
    catch { res.writeHead(404); return res.end(); }
  }
  const hit = routes.find(([p]) => req.url.startsWith(p));
  if (!hit) { res.writeHead(404); return res.end(); }
  const [prefix, port] = hit;
  const headers = { ...req.headers };
  // Like Kong: forward the apikey as the bearer when no user token is sent.
  if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
  const up = http.request({ host: '127.0.0.1', port, path: req.url.slice(prefix.length) || '/', method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode, r.headers); r.pipe(res);
  });
  up.on('error', () => { res.writeHead(502); res.end(); });
  req.pipe(up);
}).listen(54321, '127.0.0.1');
