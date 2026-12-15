import { expect, test } from 'claude-code/testing'

import { describe, owlSvg, spokenLine, voiceClip } from '../hooks/owl'

const BAND = {
  plugin: 'whos-there',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: true,
    maxRows: 20,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

test('a permission ask puts the owl card above the prompt', async ($, on) => {
  on('classic.PermissionRequest', () => ({}))

  await $.classic.PermissionRequest({
    tool_name: 'Bash',
    tool_input: { command: 'rm -rf build' },
    cwd: '/work/app',
  })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /delete files/ }))?.text).toBe('Wants to delete files')
    expect((await ui.find({ type: 'Text', text: /Look carefully/ }))).toBeDefined()
    await ui.unmount()
  }
})

test('scenes and colours match the viewer', () => {
  expect(describe('Read', { file_path: '/elsewhere/x' }, '/work/app')).toMatchObject({ scene: 'knock', risk: 'amber' })
  expect(describe('Edit', { file_path: '/work/app/a.ts' }, '/work/app')).toMatchObject({ scene: 'edit', risk: 'green', target: 'a.ts' })
  expect(describe('Bash', { command: 'git push origin main' })).toMatchObject({ scene: 'push', risk: 'red' })
  expect(describe('Bash', { command: 'sudo rm x' })).toMatchObject({ scene: 'delete', risk: 'red' })
  expect(describe('Bash', { command: 'curl -sI https://example.com' })).toMatchObject({ scene: 'web', head: 'Wants to go online using a command' })
  expect(describe('WebFetch', { url: 'https://example.com/a' })).toMatchObject({ head: 'Wants to go online', target: 'example.com' })
  expect(describe('mcp__Claude_Browser__computer', {})).toMatchObject({ scene: 'app', risk: 'amber' })
  for (const scene of ['knock', 'read', 'search', 'edit', 'create', 'plan', 'agent', 'command', 'admin', 'web', 'app', 'delete', 'push', 'other']) {
    const svg = owlSvg({ tool: 'x', scene, risk: 'red', head: '', target: '' })
    expect(svg.length < 131072).toBe(true)
  }
})

test('the owl reads its card aloud: on a press, and every time once switched on', async ($, on) => {
  const spoken: string[] = []
  const saved = new Map<string, unknown>()
  on('classic.PermissionRequest', () => ({}))
  // Stands for the engine's player: the recorded clips play, anything else falls back.
  on('audio.play', (_, e) => {
    const asset = e.clip.asset
    if (asset && asset.startsWith('voice/')) {
      spoken.push(asset)
      return { value: undefined }
    }
    return { deny: 'no such clip' }
  })
  on('audio.speak', (_, e) => {
    spoken.push(e.text)
    return { value: { via: 'system' } }
  })
  on('store.get', (_, e) => ({ value: saved.get(e.key) }))
  on('store.set', (_, e) => {
    saved.set(e.key, e.value)
    return { value: undefined }
  })

  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'curl -sI https://example.com' }, cwd: '/w' })
  expect(spoken).toEqual([])

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'hear' })
  expect(spoken).toEqual(['voice/heart/knock-knock-claude-wants-to-go-online-using-a-command-have-a-look.wav'])

  await ui.press({ key: 'voice' })
  expect(saved.get('voice')).toBe(true)

  // Picking a voice plays the line in it, and is kept for next time.
  await ui.select({ key: 'voice-pick', value: 'michael' })
  expect(saved.get('voiceName')).toBe('michael')
  expect(spoken.at(-1)).toBe('voice/michael/knock-knock-claude-wants-to-go-online-using-a-command-have-a-look.wav')
  await ui.unmount()

  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: { command: 'rm -rf build' }, cwd: '/w' })
  expect(spoken.at(-1)).toBe('voice/michael/careful-claude-wants-to-delete-files-please-look-closely.wav')
})

test('spoken lines never read out the path or command', () => {
  const line = spokenLine(describe('Read', { file_path: '/secret/plans.txt' }, '/w'))
  expect(line).toBe('Knock knock. Claude wants to open a folder outside your project. Have a look.')
  expect(spokenLine(describe('Edit', { file_path: '/w/a.ts' }, '/w'))).toBe('Quick one. Claude wants to edit a file.')
})

test('recorded clip names follow the spoken line', () => {
  expect(voiceClip('Careful! Claude wants to delete files. Please look closely.', 'bella')).toBe('voice/bella/careful-claude-wants-to-delete-files-please-look-closely.wav')
})
