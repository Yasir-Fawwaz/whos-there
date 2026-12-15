'use strict';
// Turns a raw agent hook payload into a small, privacy-friendly event
// that the viewer knows how to animate. No network, no side effects.

const path = require('path');
const fs = require('fs');
const os = require('os');

const KINDS = [
  'read', 'search', 'write', 'create', 'delete', 'command',
  'web', 'tool', 'agent', 'plan', 'push', 'admin', 'other',
];

const PHASES = ['pre', 'ask', 'post', 'idle', 'start'];

const DELETE_RE = /(^|[\s;&|(])(rm|rmdir|unlink|shred|trash|del|rd)(\s|$)|git\s+clean\b|git\s+reset\s+--hard|find\b[^\n]*\s-delete\b|Remove-Item\b/i;
const WEB_RE = /(^|[\s;&|(])(curl|wget|http|Invoke-WebRequest|iwr)(\s|$)/i;
// Sends work off this computer: pushes, publishes, deploys.
const PUSH_RE = /\bgit\s+push\b|\b(npm|pnpm|yarn)\s+publish\b|\bcargo\s+publish\b|\bgem\s+push\b|\btwine\s+upload\b|\bdocker\s+push\b|\bgh\s+release\s+create\b|\b(netlify|firebase|fly|flyctl)\s+deploy\b|\bvercel\b[^\n]*--prod\b/i;
// Changes the system itself: admin rights, system or global installs, piping a download into a shell.
const ADMIN_RE = /(^|[\s;&|(])(sudo|doas|su)(\s|$)|\b(npm|pnpm|yarn)\s+(i|install|add)\b[^\n]*\s(-g|--global)\b|\byarn\s+global\s+add\b|\b(brew|apt|apt-get|yum|dnf|pacman|zypper|port|choco|winget|snap)\s+(install|upgrade|remove|uninstall)\b|\bchmod\s+(-R\s+)?777\b|\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/i;

const MAX_TARGET = 96;

function truncate(text, max = MAX_TARGET) {
  if (typeof text !== 'string') return '';
  const oneLine = text.replace(/\s+/g, ' ').trim();
  return oneLine.length > max ? oneLine.slice(0, max - 1) + '…' : oneLine;
}

function isInside(child, parent) {
  if (!child || !parent) return true;
  const rel = path.relative(path.resolve(parent), path.resolve(parent, child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

// Show paths relative to the project, or with ~ for the home folder,
// so the viewer never needs a full absolute path.
function prettyPath(p, cwd) {
  if (!p || typeof p !== 'string') return '';
  const abs = path.resolve(cwd || process.cwd(), p);
  if (cwd && isInside(abs, cwd)) {
    return path.relative(path.resolve(cwd), abs) || '.';
  }
  const home = os.homedir();
  if (home && isInside(abs, home)) return '~/' + path.relative(home, abs);
  return abs;
}

function pickPath(input) {
  if (!input || typeof input !== 'object') return '';
  return input.file_path || input.notebook_path || input.path || '';
}

function classifyTool(toolName, input, cwd) {
  const name = String(toolName || '');
  const inp = input && typeof input === 'object' ? input : {};
  const filePath = pickPath(inp);

  if (/^mcp__/.test(name)) {
    const parts = name.split('__');
    return { kind: 'tool', target: truncate(parts.slice(1).join(' › ')) };
  }

  switch (name) {
    case 'Read':
    case 'LS':
      return { kind: 'read', target: prettyPath(filePath, cwd), filePath };
    case 'Glob':
    case 'Grep':
      return { kind: 'search', target: truncate(inp.pattern || ''), filePath };
    case 'Write': {
      let exists = false;
      try { exists = !!filePath && fs.existsSync(path.resolve(cwd || '.', filePath)); } catch (_) { /* ignore */ }
      return { kind: exists ? 'write' : 'create', target: prettyPath(filePath, cwd), filePath };
    }
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return { kind: 'write', target: prettyPath(filePath, cwd), filePath };
    case 'Bash':
    case 'BashOutput':
    case 'PowerShell': {
      const cmd = String(inp.command || '');
      if (DELETE_RE.test(cmd)) return { kind: 'delete', target: truncate(cmd) };
      if (ADMIN_RE.test(cmd)) return { kind: 'admin', target: truncate(cmd) };
      if (PUSH_RE.test(cmd)) return { kind: 'push', target: truncate(cmd) };
      if (WEB_RE.test(cmd)) return { kind: 'web', target: truncate(cmd) };
      return { kind: 'command', target: truncate(cmd) };
    }
    case 'WebFetch':
      return { kind: 'web', target: truncate(hostOf(inp.url) || inp.url || '') };
    case 'WebSearch':
      return { kind: 'web', target: truncate(inp.query || '') };
    case 'ExitPlanMode':
      return { kind: 'plan', target: 'Approve the plan to begin' };
    case 'Task':
    case 'Agent':
      return { kind: 'agent', target: truncate(inp.description || inp.subagent_type || '') };
    default:
      return { kind: 'other', target: truncate(name) };
  }
}

function hostOf(url) {
  try { return new URL(url).host; } catch (_) { return ''; }
}

const PHASE_BY_HOOK = {
  PreToolUse: 'pre',
  PermissionRequest: 'ask',
  PostToolUse: 'post',
  PostToolUseFailure: 'post',
  Stop: 'idle',
  SessionEnd: 'idle',
  SessionStart: 'start',
};

/**
 * @param {object} payload  JSON an agent sends to a hook on stdin
 * @param {string} agent    label used for theming, e.g. "claude"
 * @returns {object|null}   event for the viewer, or null to ignore
 */
function classify(payload, agent = 'agent') {
  if (!payload || typeof payload !== 'object') return null;
  const hook = payload.hook_event_name || '';
  const cwd = typeof payload.cwd === 'string' ? payload.cwd : '';

  let phase = PHASE_BY_HOOK[hook];
  if (hook === 'Notification') {
    const type = payload.notification_type || '';
    if (type === 'permission_prompt') phase = 'ask';
    else if (type === 'idle_prompt') phase = 'idle';
    else return null;
  }
  if (!phase) return null;

  const base = {
    agent: sanitizeAgent(agent),
    phase,
    kind: 'other',
    target: '',
    outside: false,
    project: cwd ? path.basename(cwd) : '',
    session: shortSession(payload.session_id),
    at: Date.now(),
  };

  if (payload.tool_name) {
    const { kind, target, filePath } = classifyTool(payload.tool_name, payload.tool_input, cwd);
    base.kind = kind;
    base.target = target;
    base.tool = truncate(String(payload.tool_name), 48);
    if (filePath && cwd) base.outside = !isInside(path.resolve(cwd, filePath), cwd);
  } else if (phase === 'ask') {
    base.target = truncate(payload.message || '');
  }

  return base;
}

function sanitizeAgent(agent) {
  return String(agent || 'agent').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) || 'agent';
}

function shortSession(id) {
  return typeof id === 'string' ? id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) : '';
}

// Validate an event coming from `whos-there emit` or an HTTP client.
function normalizeEvent(e) {
  if (!e || typeof e !== 'object') return null;
  const phase = PHASES.includes(e.phase) ? e.phase : 'pre';
  const kind = KINDS.includes(e.kind) ? e.kind : 'other';
  return {
    agent: sanitizeAgent(e.agent),
    phase,
    kind,
    target: truncate(String(e.target || '')),
    outside: !!e.outside,
    project: truncate(String(e.project || ''), 40),
    session: shortSession(e.session),
    tool: truncate(String(e.tool || ''), 48),
    at: Number.isFinite(e.at) ? e.at : Date.now(),
  };
}

module.exports = { classify, classifyTool, normalizeEvent, isInside, prettyPath, KINDS, PHASES };
