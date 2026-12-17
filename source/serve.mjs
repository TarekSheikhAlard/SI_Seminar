// Small local web server to look at the built deck. Run: node serve.mjs  ->  http://127.0.0.1:4173
//
// It also keeps every open copy of the deck in step (same slide, same click step, same demos, same timer).
// Each browser sends what the speaker does. The server stamps it with a time a little in the future
// and sends it to all browsers. All of them then apply it at the same moment (see src/sync.js).
//   HOST=0.0.0.0 node serve.mjs   lets other computers on the same network open the deck and follow it.
import http from 'node:http';
import fs from 'node:fs';

const dist = new URL('dist/', import.meta.url);
const port = Number(process.env.PORT) || 4173;
const host = process.env.HOST || '127.0.0.1';
const LEAD = 150;                                   // ms: a message is applied this long after the server got it
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json' };

/* ---------- the shared session ---------- */
let log = [], seq = 0, lastT = 0;
const clients = new Set();
const sse = (res, obj) => res.write('data: ' + JSON.stringify(obj) + '\n\n');
const hello = () => ({ type: 'hello', now: Date.now(), log });

function sync(req, res, path) {
  const head = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (path === '/sync/time') { res.writeHead(200, head); res.end(JSON.stringify({ t: Date.now() })); return; }
  if (path === '/sync/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    sse(res, hello());
    clients.add(res);
    const beat = setInterval(() => res.write(': keep-alive\n\n'), 15000);
    req.on('close', () => { clearInterval(beat); clients.delete(res); });
    return;
  }
  if ((path === '/sync/send' || path === '/sync/reset') && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      if (path === '/sync/reset') {                 // a new session: forget everything
        log = []; seq = 0; lastT = 0;
        for (const c of clients) sse(c, hello());
        res.writeHead(204); res.end(); return;
      }
      let e;
      try { e = JSON.parse(body); } catch (_) { res.writeHead(400); res.end('bad json'); return; }
      if (!e || typeof e !== 'object' || typeof e.type !== 'string') { res.writeHead(400); res.end('bad event'); return; }
      e.t = lastT = Math.max(Date.now() + LEAD, lastT);   // never earlier than the message before
      e.seq = ++seq;
      log.push(e);
      for (const c of clients) sse(c, { type: 'event', e });
      res.writeHead(204); res.end();
    });
    return;
  }
  res.writeHead(404, head); res.end('{}');
}

http.createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path.startsWith('/sync/')) { sync(req, res, path); return; }
  let name = decodeURIComponent(path).replace(/^\/+/, '') || 'index.html';
  if (name.includes('..')) { res.writeHead(400); res.end('bad path'); return; }
  fs.readFile(new URL(name, dist), (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': types[name.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
}).listen(port, host, () => console.log('deck: http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + port));
