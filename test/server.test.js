'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { createServer } = require('../lib/server');

function call(port, method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({ host: '127.0.0.1', port, path, method, headers: { 'Content-Type': 'application/json', ...headers } }, (res) => {
      let buf = ''; res.on('data', (c) => { buf += c; }); res.on('end', () => resolve({ status: res.statusCode, body: buf }));
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

test('server accepts events and streams them', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const health = await call(port, 'GET', '/health');
    assert.equal(health.status, 200);

    const received = new Promise((resolve) => {
      http.get({ host: '127.0.0.1', port, path: '/events' }, (res) => {
        let buf = '';
        res.on('data', (c) => {
          buf += c;
          const m = buf.match(/\ndata: (\{.*\})\n/) || buf.match(/^data: (\{.*\})\n/m);
          if (m) { res.destroy(); resolve(JSON.parse(m[1])); }
        });
      });
    });
    await new Promise((r) => setTimeout(r, 50));
    const post = await call(port, 'POST', '/event', { agent: 'claude', phase: 'ask', kind: 'delete', target: 'rm -rf build' });
    assert.equal(post.status, 200);
    const event = await received;
    assert.equal(event.kind, 'delete');
    assert.equal(event.phase, 'ask');

    const page = await call(port, 'GET', '/');
    assert.equal(page.status, 200);
    assert.match(page.body, /whos-there/);

    const evil = await call(port, 'POST', '/event', { kind: 'read' }, { Origin: 'https://evil.example' });
    assert.equal(evil.status, 403);

    const escape = await call(port, 'GET', '/..%2Flib%2Fserver.js');
    assert.equal(escape.status, 404);
  } finally {
    server.close();
  }
});
