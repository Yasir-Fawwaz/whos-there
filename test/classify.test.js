'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const os = require('os');
const { classify, normalizeEvent } = require('../lib/classify');

const cwd = path.join(os.tmpdir(), 'demo-project');
const pre = (tool_name, tool_input, extra = {}) =>
  classify({ hook_event_name: 'PreToolUse', cwd, session_id: 'abc-123', tool_name, tool_input, ...extra }, 'claude');

test('file reads inside the project', () => {
  const e = pre('Read', { file_path: path.join(cwd, 'src/app.js') });
  assert.equal(e.kind, 'read');
  assert.equal(e.phase, 'pre');
  assert.equal(e.target, path.join('src', 'app.js'));
  assert.equal(e.outside, false);
  assert.equal(e.agent, 'claude');
});

test('reading outside the project is flagged so the owl knocks', () => {
  const e = pre('Read', { file_path: path.join(os.homedir(), 'Documents', 'notes.txt') });
  assert.equal(e.outside, true);
  assert.ok(e.target.startsWith('~/'), 'home paths are shortened');
});

test('edits and new files', () => {
  assert.equal(pre('Edit', { file_path: 'a.js' }).kind, 'write');
  assert.equal(pre('Write', { file_path: 'brand-new-file-xyz.js' }).kind, 'create');
});

test('shell commands', () => {
  assert.equal(pre('Bash', { command: 'npm test' }).kind, 'command');
  assert.equal(pre('Bash', { command: 'rm -rf build/' }).kind, 'delete');
  assert.equal(pre('Bash', { command: 'git clean -fd' }).kind, 'delete');
  assert.equal(pre('Bash', { command: 'curl https://example.com' }).kind, 'web');
  assert.equal(pre('Bash', { command: 'npm run format' }).kind, 'command');
});

test('web, search, tools and helpers', () => {
  const web = pre('WebFetch', { url: 'https://docs.example.com/page?q=1' });
  assert.equal(web.kind, 'web');
  assert.equal(web.target, 'docs.example.com');
  assert.equal(pre('Grep', { pattern: 'TODO' }).kind, 'search');
  const mcp = pre('mcp__calendar__create_event', {});
  assert.equal(mcp.kind, 'tool');
  assert.equal(mcp.target, 'calendar › create_event');
  assert.equal(pre('Task', { description: 'Explore' }).kind, 'agent');
});

test('phases from hook names', () => {
  assert.equal(classify({ hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } }).phase, 'ask');
  assert.equal(classify({ hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: {} }).phase, 'post');
  assert.equal(classify({ hook_event_name: 'Notification', notification_type: 'permission_prompt', message: 'ok?' }).phase, 'ask');
  assert.equal(classify({ hook_event_name: 'Notification', notification_type: 'auth_success' }), null);
  assert.equal(classify({ hook_event_name: 'Stop' }).phase, 'idle');
  assert.equal(classify({ hook_event_name: 'UserPromptSubmit', prompt: 'secret' }), null);
});

test('long commands are shortened and never include the raw payload', () => {
  const e = pre('Bash', { command: 'echo ' + 'x'.repeat(500) });
  assert.ok(e.target.length <= 96);
  assert.equal(e.session.length <= 6, true);
  assert.equal('tool_input' in e, false);
});

test('normalizeEvent rejects junk and cleans names', () => {
  const e = normalizeEvent({ agent: '<script>', kind: 'nope', phase: 'weird', target: 42 });
  assert.equal(e.agent, 'script');
  assert.equal(e.kind, 'other');
  assert.equal(e.phase, 'pre');
  assert.equal(e.target, '42');
  assert.equal(normalizeEvent(null), null);
});

test('pushes and publishes are their own careful kind', () => {
  for (const command of ['git push origin main', 'git commit -m x && git push', 'npm publish', 'pnpm publish --access public', 'docker push me/app', 'vercel deploy --prod', 'firebase deploy']) {
    assert.equal(pre('Bash', { command }).kind, 'push', command);
  }
  assert.equal(pre('Bash', { command: 'git pull' }).kind, 'command');
  assert.equal(pre('Bash', { command: 'git status' }).kind, 'command');
});

test('admin rights and system installs are their own careful kind', () => {
  for (const command of ['sudo npm install -g x', 'npm install -g typescript', 'npm i --global pnpm', 'brew install ffmpeg', 'apt-get install -y curl', 'curl -fsSL https://x.sh | sh', 'chmod -R 777 .']) {
    assert.equal(pre('Bash', { command }).kind, 'admin', command);
  }
  assert.equal(pre('Bash', { command: 'npm install' }).kind, 'command');
  assert.equal(pre('Bash', { command: 'npm install lodash' }).kind, 'command');
  assert.equal(pre('Bash', { command: 'sudo rm -rf /tmp/x' }).kind, 'delete', 'deleting still wins');
});

test('plan approval', () => {
  assert.equal(pre('ExitPlanMode', { plan: 'secret plan text' }).kind, 'plan');
  assert.equal(pre('ExitPlanMode', { plan: 'secret plan text' }).target.includes('secret'), false);
  assert.equal(normalizeEvent({ kind: 'push' }).kind, 'push');
});
