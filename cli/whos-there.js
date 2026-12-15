#!/usr/bin/env node
'use strict';
// whos-there: see what your AI coding agent is asking to do.
//
//   whos-there serve            run the viewer server in this terminal
//   whos-there start            start the server in the background (if needed)
//   whos-there open             start if needed, then open the viewer
//   whos-there hook --agent X   read a hook payload on stdin and forward it
//   whos-there emit ...         send an event by hand (for any agent / script)
//   whos-there demo             play every scene once
//   whos-there status           is the server running?

const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const { spawn } = require('child_process');
const { classify, normalizeEvent } = require('../lib/classify');
const { PORT, HOST, DISABLED, AUTO_OPEN } = require('../lib/config');

const VIEWER_URL = `http://${HOST}:${PORT}`;

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[key] = true;
      else { out[key] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

function request(method, pathname, body, timeoutMs = 400) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request({
      host: HOST, port: PORT, path: pathname, method,
      headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {},
      timeout: timeoutMs,
    }, (res) => {
      let buf = '';
      res.on('data', (c) => { buf += c; });
      res.on('end', () => resolve({ ok: res.statusCode === 200, body: buf }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'timeout' }); });
    req.on('error', (err) => resolve({ ok: false, error: err.code || String(err) }));
    if (data) req.write(data);
    req.end();
  });
}

async function isRunning() {
  const r = await request('GET', '/health');
  return r.ok && /whos-there/.test(r.body);
}

function spawnServer() {
  const child = spawn(process.execPath, [__filename, 'serve', '--quiet'], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

async function ensureRunning() {
  if (await isRunning()) return true;
  spawnServer();
  for (let i = 0; i < 15; i++) {
    await new Promise((r) => setTimeout(r, 100));
    if (await isRunning()) return true;
  }
  return false;
}

function openBrowser(url) {
  const cmd = process.platform === 'darwin' ? 'open'
    : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
  } catch (_) {
    console.log(`Open ${url} in your browser.`);
  }
}

// The viewer is a small pop-up card, so open it as a small app window when a
// Chromium-based browser is installed. Falls back to a normal browser tab.
const POPUP_SIZE = '--window-size=400,236';
const MAC_BROWSERS = ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'];
const LINUX_BROWSERS = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'];

function findMacBrowser() {
  const dirs = ['/Applications', path.join(os.homedir(), 'Applications')];
  for (const name of MAC_BROWSERS) {
    if (dirs.some((d) => fs.existsSync(path.join(d, `${name}.app`)))) return name;
  }
  return null;
}

function findOnPath(names) {
  const dirs = String(process.env.PATH || '').split(path.delimiter);
  for (const name of names) {
    for (const d of dirs) {
      const full = path.join(d, name);
      try { fs.accessSync(full, fs.constants.X_OK); return full; } catch (_) { /* keep looking */ }
    }
  }
  return null;
}

function openPopup(url, { tab = false } = {}) {
  if (tab || process.env.WHOS_THERE_WINDOW === 'tab') { openBrowser(url); return; }
  const app = `--app=${url}`;
  try {
    if (process.platform === 'darwin') {
      const browser = findMacBrowser();
      if (browser) {
        spawn('open', ['-na', browser, '--args', app, POPUP_SIZE], { detached: true, stdio: 'ignore' }).unref();
        return;
      }
    } else if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', 'msedge', app, POPUP_SIZE], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      return;
    } else {
      const exe = findOnPath(LINUX_BROWSERS);
      if (exe) {
        spawn(exe, [app, POPUP_SIZE], { detached: true, stdio: 'ignore' }).unref();
        return;
      }
    }
  } catch (_) { /* fall back to a normal tab */ }
  openBrowser(url);
}

function readStdin() {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) { resolve(''); return; }
    let buf = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { buf += c; });
    process.stdin.on('end', () => resolve(buf));
    process.stdin.on('error', () => resolve(buf));
  });
}

// Hooks must never slow down or break the agent: always exit 0, print nothing.
async function runHook(args) {
  if (DISABLED) return;
  const raw = await readStdin();
  let payload;
  try { payload = JSON.parse(raw); } catch (_) { return; }

  if (payload.hook_event_name === 'SessionStart') {
    const started = await ensureRunning();
    if (started && AUTO_OPEN) openPopup(VIEWER_URL);
  }

  const event = classify(payload, args.agent || 'agent');
  if (!event) return;
  const r = await request('POST', '/event', event);
  if (!r.ok && r.error === 'ECONNREFUSED') {
    spawnServer();
  }
}

async function runEmit(args) {
  const event = normalizeEvent({
    agent: args.agent || 'agent',
    phase: args.phase || 'pre',
    kind: args.kind || 'other',
    target: args.target || '',
    outside: args.outside === true || args.outside === 'true',
    project: args.project || path.basename(process.cwd()),
  });
  await ensureRunning();
  const r = await request('POST', '/event', event);
  if (!r.ok) {
    console.error('whos-there: could not reach the viewer server.');
    process.exitCode = 1;
  }
}

const DEMO = [
  { phase: 'start', kind: 'other', target: '' },
  { phase: 'ask', kind: 'write', target: 'src/app.js' },
  { phase: 'ask', kind: 'create', target: 'src/utils/dates.js' },
  { phase: 'pre', kind: 'read', target: 'README.md' },
  { phase: 'pre', kind: 'search', target: 'TODO' },
  { phase: 'ask', kind: 'agent', target: 'Review the tests' },
  { phase: 'ask', kind: 'plan', target: 'Approve the plan to begin' },
  { phase: 'ask', kind: 'read', target: '~/Downloads/brand-assets', outside: true },
  { phase: 'ask', kind: 'command', target: 'npm test' },
  { phase: 'ask', kind: 'web', target: 'docs.example.com' },
  { phase: 'ask', kind: 'tool', target: 'notion › search' },
  { phase: 'ask', kind: 'delete', target: 'rm -rf dist' },
  { phase: 'post', kind: 'delete', target: 'rm -rf dist' },
  { phase: 'ask', kind: 'push', target: 'git push origin main' },
  { phase: 'ask', kind: 'admin', target: 'sudo npm install -g …' },
  { phase: 'idle', kind: 'other', target: '' },
];

async function runDemo(args) {
  if (!(await ensureRunning())) {
    console.error('whos-there: could not start the viewer server.');
    process.exitCode = 1;
    return;
  }
  if (!args['no-open']) openPopup(VIEWER_URL, { tab: !!args.tab });
  const agents = String(args.agent || 'claude').split(',');
  const delay = Number(args.delay) || 3400;
  console.log(`Playing ${DEMO.length} scenes at ${VIEWER_URL}`);
  let i = 0;
  for (const step of DEMO) {
    const agent = agents[i++ % agents.length];
    await request('POST', '/event', normalizeEvent({ ...step, agent, project: 'demo-project', tool: 'demo' }));
    await new Promise((r) => setTimeout(r, delay));
  }
}

function help() {
  console.log(`whos-there — see what your AI coding agent is asking to do

Usage:
  whos-there open [--tab]             start the viewer and open the pop-up window
                                      (--tab: use a normal browser tab instead)
  whos-there serve                    run the viewer server in the foreground
  whos-there start                    start the viewer server in the background
  whos-there status                   check whether the server is running
  whos-there demo [--agent claude] [--tab]   play every scene
  whos-there hook --agent <name>      read an agent hook payload on stdin
  whos-there emit --agent <name> --kind <kind> --phase <phase> --target <text> [--outside]

Kinds:  read search write create agent plan (routine)
        command web tool other (have a look)
        delete push admin (look carefully)
Phases: pre (working) ask (needs permission) post (done) idle start

Environment:
  WHOS_THERE_PORT=7357   port for the local viewer
  WHOS_THERE_OPEN=1      open the viewer when an agent session starts
  WHOS_THERE_DISABLE=1   turn the hooks off without uninstalling
  WHOS_THERE_WINDOW=tab  open a normal browser tab instead of the pop-up window`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || 'help';
  switch (cmd) {
    case 'serve':
      require('../lib/server').start({ quiet: !!args.quiet });
      break;
    case 'start':
      console.log((await ensureRunning()) ? `Running at ${VIEWER_URL}` : 'Could not start the server.');
      break;
    case 'open':
      await ensureRunning();
      openPopup(VIEWER_URL, { tab: !!args.tab });
      console.log(VIEWER_URL);
      break;
    case 'status':
      console.log((await isRunning()) ? `Running at ${VIEWER_URL}` : 'Not running.');
      break;
    case 'hook':
      try { await runHook(args); } catch (_) { /* never break the agent */ }
      process.exit(0);
      break;
    case 'emit':
      await runEmit(args);
      break;
    case 'demo':
      await runDemo(args);
      break;
    default:
      help();
  }
}

main();
