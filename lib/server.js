'use strict';
// Tiny local server: receives events, streams them to the viewer.
// Listens on 127.0.0.1 only. No dependencies.

const http = require('http');
const fs = require('fs');
const path = require('path');
const { normalizeEvent } = require('./classify');
const { PORT, HOST } = require('./config');

const VIEWER_DIR = path.join(__dirname, '..', 'viewer');
const MAX_BODY = 16 * 1024;
const HISTORY = 30;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};

function createServer() {
  const clients = new Set();
  const history = [];

  function broadcast(event) {
    history.push(event);
    if (history.length > HISTORY) history.shift();
    const line = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of clients) res.write(line);
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${HOST}`);

    // Only accept requests addressed to this machine.
    const host = (req.headers.host || '').split(':')[0];
    if (!['127.0.0.1', 'localhost'].includes(host)) {
      res.writeHead(403).end();
      return;
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      json(res, 200, { ok: true, name: 'whos-there', clients: clients.size });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`event: history\ndata: ${JSON.stringify(history)}\n\n`);
      clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => { clearInterval(ping); clients.delete(res); });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/event') {
      // Browsers send an Origin header; agents and scripts do not.
      // Refuse cross-site pages from injecting events.
      if (req.headers.origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.origin)) {
        res.writeHead(403).end();
        return;
      }
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > MAX_BODY) req.destroy();
      });
      req.on('end', () => {
        let event;
        try { event = normalizeEvent(JSON.parse(body)); } catch (_) { event = null; }
        if (!event) { json(res, 400, { ok: false }); return; }
        broadcast(event);
        json(res, 200, { ok: true });
      });
      return;
    }

    if (req.method === 'GET') {
      serveStatic(url.pathname, res);
      return;
    }

    res.writeHead(405).end();
  });

  return server;
}

function serveStatic(pathname, res) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.resolve(VIEWER_DIR, rel);
  if (!file.startsWith(VIEWER_DIR + path.sep)) { res.writeHead(404).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

function start({ port = PORT, quiet = false } = {}) {
  const server = createServer();
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      if (!quiet) console.log(`whos-there is already running on http://${HOST}:${port}`);
      process.exit(0);
    }
    throw err;
  });
  server.listen(port, HOST, () => {
    if (!quiet) console.log(`whos-there viewer: http://${HOST}:${port}`);
  });
  return server;
}

module.exports = { createServer, start };
