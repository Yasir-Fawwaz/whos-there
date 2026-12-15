import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { OwlAsk, OwlRisk, OwlVoice } from '../types'

// The permission ask on screen now, or null. Set when the app is about to ask
// the person, cleared once the call runs, is refused or the turn ends.
const current = atom({ plugin: 'whos-there', key: 'ask' } as const, null)
// Whether the owl reads each new ask out loud. Kept across sessions in $.store.
const voice = atom({ plugin: 'whos-there', key: 'voice' } as const, false)
const VOICE_KEY = 'voice'
// Which recorded voice speaks. Kept across sessions in $.store too.
const voiceName = atom({ plugin: 'whos-there', key: 'voiceName' } as const, 'heart')
const VOICE_NAME_KEY = 'voiceName'

export const VOICES: readonly { id: OwlVoice; label: string }[] = [
  { id: 'heart', label: 'Heart' },
  { id: 'bella', label: 'Bella' },
  { id: 'michael', label: 'Michael' },
]
const isVoice = (v: unknown): v is OwlVoice => VOICES.some((x) => x.id === v)

/* ------------------------------------------------------------------ */
/* What is being asked, and how careful to be                          */
/* ------------------------------------------------------------------ */

type Kind =
  | 'read' | 'search' | 'write' | 'create' | 'agent' | 'plan'
  | 'command' | 'web' | 'tool' | 'other'
  | 'delete' | 'push' | 'admin'

const DELETE_RE = /(^|[\s;&|(])(rm|rmdir|unlink|shred|trash|del|rd)(\s|$)|git\s+clean\b|git\s+reset\s+--hard|find\b[^\n]*\s-delete\b|Remove-Item\b/i
const WEB_RE = /(^|[\s;&|(])(curl|wget|http|Invoke-WebRequest|iwr)(\s|$)/i
const PUSH_RE = /\bgit\s+push\b|\b(npm|pnpm|yarn)\s+publish\b|\bcargo\s+publish\b|\bgem\s+push\b|\btwine\s+upload\b|\bdocker\s+push\b|\bgh\s+release\s+create\b|\b(netlify|firebase|fly|flyctl)\s+deploy\b|\bvercel\b[^\n]*--prod\b/i
const ADMIN_RE = /(^|[\s;&|(])(sudo|doas|su)(\s|$)|\b(npm|pnpm|yarn)\s+(i|install|add)\b[^\n]*\s(-g|--global)\b|\byarn\s+global\s+add\b|\b(brew|apt|apt-get|yum|dnf|pacman|zypper|port|choco|winget|snap)\s+(install|upgrade|remove|uninstall)\b|\bchmod\s+(-R\s+)?777\b|\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/i

const RISK_OF: Record<Kind | 'knock', OwlRisk> = {
  read: 'green', search: 'green', write: 'green', create: 'green', agent: 'green', plan: 'green',
  command: 'amber', web: 'amber', tool: 'amber', other: 'amber', knock: 'amber',
  delete: 'red', push: 'red', admin: 'red',
}
const ASK: Record<Kind, string> = {
  read: 'Wants to read a file',
  search: 'Wants to search your files',
  write: 'Wants to edit a file',
  create: 'Wants to create a new file',
  agent: 'Wants to start a helper agent',
  plan: 'Has a plan and wants to start',
  command: 'Wants to run a command',
  web: 'Wants to go online',
  tool: 'Wants to use a connected app',
  other: 'Wants your OK',
  delete: 'Wants to delete files',
  push: 'Wants to send your code online',
  admin: 'Wants to run an admin command',
}
const SCENE_OF: Partial<Record<Kind, string>> = { write: 'edit', tool: 'app' }
const KNOCKABLE: Kind[] = ['read', 'search', 'write', 'create']

export const RISK: Record<OwlRisk, { label: string; scarf: string; theme: 'success' | 'warning' | 'error' }> = {
  green: { label: 'Routine', scarf: '#3aa76d', theme: 'success' },
  amber: { label: 'Have a look', scarf: '#f08c2a', theme: 'warning' },
  red: { label: 'Look carefully', scarf: '#e0473c', theme: 'error' },
}

const short = (text: string, max = 80) => {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length > max ? one.slice(0, max - 1) + '…' : one
}
const field = (input: unknown, ...keys: string[]): string => {
  if (!input || typeof input !== 'object') return ''
  for (const k of keys) {
    const v = (input as Record<string, unknown>)[k]
    if (typeof v === 'string' && v) return v
  }
  return ''
}
const home = (p: string) => p.replace(/^\/(Users|home)\/[^/]+/, '~')
const isOutside = (p: string, cwd: string | undefined) => {
  if (!p) return false
  if (p.startsWith('../')) return true
  if (!p.startsWith('/') || !cwd) return false
  const root = cwd.replace(/\/+$/, '')
  return p !== root && !p.startsWith(root + '/')
}
const pretty = (p: string, cwd: string | undefined) => {
  const root = (cwd || '').replace(/\/+$/, '')
  if (root && p.startsWith(root + '/')) return p.slice(root.length + 1)
  return home(p)
}

export function describe(tool: string, input: unknown, cwd?: string): OwlAsk {
  let kind: Kind = 'other'
  let target = ''
  const file = field(input, 'file_path', 'notebook_path', 'path')

  if (tool.startsWith('mcp__')) {
    kind = 'tool'
    target = tool.split('__').slice(1).join(' › ')
  } else {
    switch (tool) {
      case 'Read': case 'LS': kind = 'read'; target = pretty(file, cwd); break
      case 'Glob': case 'Grep': kind = 'search'; target = field(input, 'pattern'); break
      case 'Write': kind = 'create'; target = pretty(file, cwd); break
      case 'Edit': case 'MultiEdit': case 'NotebookEdit': kind = 'write'; target = pretty(file, cwd); break
      case 'Bash': case 'PowerShell': {
        const cmd = field(input, 'command')
        kind = DELETE_RE.test(cmd) ? 'delete'
          : ADMIN_RE.test(cmd) ? 'admin'
          : PUSH_RE.test(cmd) ? 'push'
          : WEB_RE.test(cmd) ? 'web' : 'command'
        target = cmd
        break
      }
      case 'WebFetch': {
        kind = 'web'
        const url = field(input, 'url')
        target = url.replace(/^[a-z]+:\/\//i, '').split('/')[0] || url
        break
      }
      case 'WebSearch': kind = 'web'; target = field(input, 'query'); break
      case 'Task': case 'Agent': kind = 'agent'; target = field(input, 'description', 'subagent_type'); break
      case 'ExitPlanMode': kind = 'plan'; target = 'Approve the plan to begin'; break
      default: kind = 'other'; target = tool
    }
  }

  const outside = KNOCKABLE.includes(kind) && isOutside(file, cwd)
  const scene = outside ? 'knock' : (SCENE_OF[kind] ?? kind)
  const risk = RISK_OF[outside ? 'knock' : kind]
  const viaCommand = kind === 'web' && (tool === 'Bash' || tool === 'PowerShell')
  const head = outside
    ? (kind === 'read' ? 'Wants to open a folder outside your project' : `${ASK[kind]} outside your project`)
    : viaCommand ? 'Wants to go online using a command' : ASK[kind]
  return { tool, scene, risk, head, target: short(target) }
}

/* ------------------------------------------------------------------ */
/* The owl, as one animated SVG                                        */
/* ------------------------------------------------------------------ */

const C = (tag: string, a: string, fill: string, small?: boolean) =>
  `<${tag} ${a} fill="${fill}" filter="url(#${small ? 'depth-s' : 'depth'})"/>`
const F = (tag: string, a: string, fill: string) => `<${tag} ${a} fill="${fill}" filter="url(#plush)"/>`
const S = (tag: string, a: string, small?: boolean) =>
  `<${tag} ${a} class="scarf" filter="url(#${small ? 'depth-s' : 'depth'})"/>`
const BROWN = '#8b5437', WING = '#74432c', TUFT = '#7a462e', CREAM = '#f4e4cd', BELLY = '#f5e6d0', GOLD = '#f2a03c'
const star = (x: number, y: number, cls: string) =>
  `<path class="spark ${cls}" d="M${x} ${y - 4.5}q1 3.5 4.5 4.5q-3.5 1-4.5 4.5q-1-3.5-4.5-4.5q3.5-1 4.5-4.5z" fill="#f9c74f"/>`

const LIGHT = (std: number, surf: number, spec: number, exp: number, tail = '') => `
<feGaussianBlur in="SourceAlpha" stdDeviation="${std}" result="h"/>
<feDiffuseLighting in="h" surfaceScale="${surf}" diffuseConstant="1" lighting-color="#fff" result="d"><feDistantLight azimuth="225" elevation="48"/></feDiffuseLighting>
<feComponentTransfer in="d" result="d2"><feFuncR type="linear" slope="1.3" intercept=".02"/><feFuncG type="linear" slope="1.3" intercept=".02"/><feFuncB type="linear" slope="1.3" intercept=".02"/></feComponentTransfer>
<feBlend in="SourceGraphic" in2="d2" mode="multiply" result="lit"/>
<feSpecularLighting in="h" surfaceScale="${surf}" specularConstant="${spec}" specularExponent="${exp}" lighting-color="#fff4e6" result="s"><feDistantLight azimuth="225" elevation="58"/></feSpecularLighting>
<feComposite in="lit" in2="s" operator="arithmetic" k2="1" k3="${spec + 0.08}" result="out"/>
<feComposite in="out" in2="SourceAlpha" operator="in" result="clay"/>${tail}`

const DEFS = `<defs>
<radialGradient id="clay" cx=".32" cy=".26" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".32" stop-color="#fff" stop-opacity=".08"/><stop offset=".68" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient>
<radialGradient id="stage" cx=".38" cy=".3" r=".9"><stop offset="0" stop-color="#fff6e8"/><stop offset="1" stop-color="#f8e0c4"/></radialGradient>
<radialGradient id="stage-red" cx=".38" cy=".3" r=".9"><stop offset="0" stop-color="#ffe4df"/><stop offset="1" stop-color="#f7bdb3"/></radialGradient>
<filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.3" flood-color="#3a1a08" flood-opacity=".28"/></filter>
<filter id="depth" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">${LIGHT(3.4, 6, 0.42, 16)}</filter>
<filter id="depth-s" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">${LIGHT(1.4, 3.5, 0.5, 18)}</filter>
<filter id="plush" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">${LIGHT(3.4, 6, 0.38, 14,
  '<feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4" result="noise"/><feDisplacementMap in="clay" in2="noise" scale=".8" xChannelSelector="R" yChannelSelector="G"/>')}</filter>
<clipPath id="globeclip"><circle cx="110" cy="96" r="21"/></clipPath>
<clipPath id="card"><rect width="140" height="140" rx="14"/></clipPath>
</defs>`

const STYLE = `<style>
*{transform-box:view-box}
.scarf{fill:var(--scarf)}.shadow{fill:rgba(90,45,10,.16)}.sweat,.zzz{opacity:0}
.owl{transform-origin:50px 126px;animation:enter .75s cubic-bezier(.3,1.35,.5,1) .3s both,hop 3.4s ease-in-out 1.1s infinite}
@keyframes enter{0%{transform:translateX(-74px) rotate(-10deg)}70%{transform:translateX(3px) rotate(2deg)}100%{transform:none}}
@keyframes hop{0%,40%{transform:none}45%{transform:translateY(-3px)}50%,100%{transform:none}}
.head{transform-origin:50px 88px;animation:tilt 3.4s ease-in-out 1.1s infinite}
@keyframes tilt{0%,30%{transform:rotate(4deg)}40%,72%{transform:rotate(-9deg) translateY(-1px)}82%,100%{transform:rotate(4deg)}}
.look{animation:look 3.4s ease-in-out 1.1s infinite}
@keyframes look{0%,30%{transform:translate(2.2px,.5px)}40%,72%{transform:translate(0,-.6px)}82%,100%{transform:translate(2.2px,.5px)}}
.lid{transform-box:fill-box;transform-origin:50% 0;transform:scaleY(0);animation:blink 3.4s linear 1.1s infinite}
@keyframes blink{0%,49%,53.5%,86%,91%,100%{transform:scaleY(0)}51%,88.5%{transform:scaleY(1)}}
.ends{transform-origin:60px 96px;animation:sway 3.4s ease-in-out 1.1s infinite}
@keyframes sway{0%,10%{transform:rotate(0)}15%{transform:rotate(7deg)}23%{transform:rotate(-5deg)}30%{transform:rotate(4deg)}40%{transform:rotate(-2deg)}50%,100%{transform:rotate(0)}}
.foot-r{transform-box:fill-box;transform-origin:0% 60%;animation:tap 3.4s ease-in-out 1.1s infinite}
@keyframes tap{0%,74%,79%,83%,100%{transform:none}76.5%,81%{transform:rotate(-16deg)}}
.wing-r{transform-origin:72px 88px}.wing-l{transform-origin:28px 88px}
.worried .owl{animation:enter .75s cubic-bezier(.3,1.35,.5,1) .3s both}
.worried .wing-r{transform:rotate(20deg)}.worried .wing-l{transform:rotate(-20deg)}
.worried .head{animation:shake 3.4s ease-in-out 1.1s infinite}
@keyframes shake{0%,30%{transform:rotate(4deg)}33%{transform:rotate(-3deg)}36%{transform:rotate(3deg)}39%{transform:rotate(-2deg)}42%,72%{transform:rotate(0)}82%,100%{transform:rotate(4deg)}}
.worried .sweat{animation:drip 3.4s ease-in 1.1s infinite}
@keyframes drip{0%,34%{opacity:0;transform:none}42%{opacity:1;transform:none}70%{opacity:1;transform:translateY(5px)}76%,100%{opacity:0;transform:translateY(7px)}}
.s-knock .wing-r{animation:knock 3.4s ease-in-out 1.1s infinite}
@keyframes knock{0%,6%{transform:rotate(0)}11%{transform:rotate(-20deg)}15%{transform:rotate(-40deg)}19%{transform:rotate(-20deg)}23%{transform:rotate(-40deg)}28%{transform:rotate(-16deg)}34%,100%{transform:rotate(0)}}
.s-knock .owl-body{transform-origin:50px 126px;animation:squash 3.4s ease-in-out 1.1s infinite}
@keyframes squash{0%,12%,18%,20%,26%,100%{transform:none}15%,23%{transform:translateX(1px) scale(1.035,.965)}}
.folder{transform-origin:110px 126px;animation:jolt 3.4s linear 1.1s infinite}
@keyframes jolt{0%,14.5%,17%,22.5%,25%,100%{transform:none}15.2%,23.2%{transform:translateX(1.2px) rotate(.8deg)}}
.impact{opacity:0;transform-origin:99px 100px;animation:impact 3.4s ease-out 1.1s infinite}
@keyframes impact{0%,14.5%,19%,22.5%,27%,100%{opacity:0;transform:scale(.6)}15.5%,23.5%{opacity:1;transform:scale(1.1)}}
.hl{animation:readline 3.4s ease-in-out 1.1s infinite}
@keyframes readline{0%,6%{transform:none;opacity:0}10%{opacity:.9}26%{transform:translateY(7px)}42%{transform:translateY(14px)}58%{transform:translateY(28px);opacity:.9}66%,100%{transform:translateY(28px);opacity:0}}
.glass{animation:hunt 3.4s ease-in-out 1.1s infinite}
@keyframes hunt{0%,100%{transform:translate(-6px,-4px)}25%{transform:translate(8px,2px)}50%{transform:translate(-4px,14px)}75%{transform:translate(9px,16px)}}
.newline{transform-box:fill-box;transform-origin:0 50%;animation:grow 3.4s ease-in-out 1.1s infinite}
.pen{animation:write 3.4s ease-in-out 1.1s infinite}
@keyframes grow{0%,8%{transform:scaleX(0)}55%,90%{transform:scaleX(1)}100%{transform:scaleX(0)}}
@keyframes write{0%,8%{transform:none}20%{transform:translate(8px,0)}32%{transform:translate(15px,0)}46%{transform:translate(21px,0)}55%,88%{transform:translate(24px,0)}100%{transform:none}}
.newpage{transform-origin:110px 124px;animation:popup 3.4s cubic-bezier(.3,1.4,.5,1) 1.1s infinite}
@keyframes popup{0%,4%{transform:scale(0)}18%{transform:scale(1.08)}24%,86%{transform:scale(1)}96%,100%{transform:scale(0)}}
.spark{transform-box:fill-box;transform-origin:50% 50%;transform:scale(0);animation:twinkle 3.4s ease-in-out 1.1s infinite}
.spark.b{animation-delay:1.35s}.spark.c{animation-delay:1.6s}
@keyframes twinkle{0%,14%,40%,100%{transform:scale(0)}22%{transform:scale(1.2) rotate(20deg)}30%{transform:scale(.8)}}
.tick{stroke-dasharray:1;stroke-dashoffset:1}
.t1{animation:tick1 3.4s ease-out 1.1s infinite}.t2{animation:tick2 3.4s ease-out 1.1s infinite}.t3{animation:tick3 3.4s ease-out 1.1s infinite}
@keyframes tick1{0%,10%{stroke-dashoffset:1}18%,92%{stroke-dashoffset:0}100%{stroke-dashoffset:1}}
@keyframes tick2{0%,24%{stroke-dashoffset:1}32%,92%{stroke-dashoffset:0}100%{stroke-dashoffset:1}}
@keyframes tick3{0%,38%{stroke-dashoffset:1}46%,92%{stroke-dashoffset:0}100%{stroke-dashoffset:1}}
.mini{transform-box:fill-box;transform-origin:50% 100%;animation:minihop .9s ease-in-out 1.1s infinite}.mini.m2{animation-delay:1.55s}
@keyframes minihop{0%,60%,100%{transform:none}30%{transform:translateY(-6px) scaleY(1.04)}}
.s-command .wing-r,.s-admin .wing-r{animation:typing 3.4s ease-in-out 1.1s infinite}
@keyframes typing{0%,6%,34%,100%{transform:rotate(0)}10%,18%,26%{transform:rotate(-15deg)}14%,22%,30%{transform:rotate(-6deg)}}
.typed{transform-box:fill-box;transform-origin:0 50%;animation:type 3.4s steps(8) 1.1s infinite}
@keyframes type{0%,6%{transform:scaleX(0)}32%,92%{transform:scaleX(1)}100%{transform:scaleX(0)}}
.cursor{animation:cur 3.4s steps(8) 1.1s infinite,blinkc .8s steps(1) infinite}
@keyframes cur{0%,6%{transform:translateX(-29px)}32%,92%{transform:none}100%{transform:translateX(-29px)}}
@keyframes blinkc{50%{opacity:0}}
.badge{transform-origin:131px 74px;animation:pulse 1.2s ease-in-out infinite}
@keyframes pulse{50%{transform:scale(1.18)}}
.lands{animation:spin 3.4s linear infinite}@keyframes spin{to{transform:translateX(-42px)}}
.globe-float{animation:float 3.4s ease-in-out infinite}@keyframes float{50%{transform:translateY(-3px)}}
.plug{animation:plugin 3.4s cubic-bezier(.4,1.3,.5,1) 1.1s infinite}
@keyframes plugin{0%,8%{transform:translateX(-11px)}22%,74%{transform:none}86%,100%{transform:translateX(-11px)}}
.zap{opacity:0;transform-origin:117px 96px;animation:zap 3.4s ease-out 1.1s infinite}
@keyframes zap{0%,20%,34%,100%{opacity:0;transform:scale(.5)}24%{opacity:1;transform:scale(1.15)}}
.drop{animation:drop 3.4s ease-in 1.1s infinite}
@keyframes drop{0%{transform:translateY(-18px) rotate(-12deg);opacity:0}10%{transform:none;opacity:1}30%{transform:translateY(3px) rotate(5deg)}50%{transform:translateY(40px) rotate(12deg);opacity:1}55%,100%{transform:translateY(46px) rotate(12deg);opacity:0}}
.bin-lid{transform-origin:95px 92px;animation:lid 3.4s ease-in-out 1.1s infinite}
@keyframes lid{0%,26%,62%,100%{transform:none}34%,52%{transform:rotate(-30deg)}}
.bin{transform-origin:113px 126px;animation:thud 3.4s ease-out 1.1s infinite}
@keyframes thud{0%,53%,62%,100%{transform:none}56%{transform:scale(1.05,.95)}59%{transform:rotate(-2deg)}}
.plane{animation:fly 3.4s ease-in 1.1s infinite}
@keyframes fly{0%,6%{transform:scale(.5);opacity:0}14%{transform:none;opacity:1}26%{transform:translate(2px,-3px) rotate(-4deg)}58%{transform:translate(30px,-48px) rotate(-14deg);opacity:1}64%,100%{transform:translate(34px,-54px) rotate(-14deg);opacity:0}}
.trail{stroke-dasharray:3 4;animation:trail 3.4s linear 1.1s infinite}
@keyframes trail{0%,22%{opacity:0}34%,60%{opacity:.7}70%,100%{opacity:0}}
.bubble{transform-origin:108px 100px;animation:bob 1.6s ease-in-out infinite}
@keyframes bob{50%{transform:translateY(-4px) scale(1.04)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`

function owl(): string {
  return `
<ellipse class="shadow" cx="50" cy="127.5" rx="26" ry="3.4"/>
<g class="owl"><g class="owl-body" filter="url(#soft)">
  ${C('ellipse', 'cx="42" cy="125" rx="6.5" ry="3.4"', GOLD, true)}
  <g class="foot-r">${C('ellipse', 'cx="58" cy="125" rx="6.5" ry="3.4"', GOLD, true)}</g>
  <g class="wing-l">${F('ellipse', 'cx="25" cy="100" rx="8" ry="16" transform="rotate(14 25 100)"', WING)}</g>
  ${F('ellipse', 'cx="50" cy="99" rx="27" ry="27"', BROWN)}
  ${F('ellipse', 'cx="50" cy="106" rx="17" ry="17"', BELLY)}
  <path d="M42 101.5q4 3 8 0M50 101.5q4 3 8 0M46 109.5q4 3 8 0" stroke="#d8c0a0" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <g class="head">
    ${F('path', 'd="M24 53Q19 32 33 39Q31 45 37 49Z"', TUFT)}
    ${F('path', 'd="M76 53Q81 32 67 39Q69 45 63 49Z"', TUFT)}
    ${F('ellipse', 'cx="50" cy="64" rx="30" ry="26"', BROWN)}
    <path d="M45 41q2-6 6-1M51 40q4-5 6 1" stroke="${BROWN}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    ${C('circle', 'cx="38.5" cy="65" r="14"', CREAM)}
    ${C('circle', 'cx="61.5" cy="65" r="14"', CREAM)}
    ${F('path', 'd="M43 47Q50 51 57 47Q54.5 55 50 60Q45.5 55 43 47Z"', BROWN)}
    ${C('circle', 'cx="39" cy="66" r="10.2"', '#fffdf9', true)}
    ${C('circle', 'cx="61" cy="66" r="10.2"', '#fffdf9', true)}
    <g class="look">
      <circle cx="39.6" cy="66.6" r="7.6" fill="#4a2a1a"/><circle cx="60.4" cy="66.6" r="7.6" fill="#4a2a1a"/>
      <circle cx="39.6" cy="66.6" r="4.6" fill="#140906"/><circle cx="60.4" cy="66.6" r="4.6" fill="#140906"/>
      <circle cx="36.8" cy="63.4" r="2.9" fill="#fff"/><circle cx="57.6" cy="63.4" r="2.9" fill="#fff"/>
      <circle cx="42.3" cy="69.4" r="1.2" fill="#fff" opacity=".85"/><circle cx="63.1" cy="69.4" r="1.2" fill="#fff" opacity=".85"/>
    </g>
    <ellipse class="lid" cx="39" cy="66" rx="11" ry="11" fill="#ecd7b9"/>
    <ellipse class="lid" cx="61" cy="66" rx="11" ry="11" fill="#ecd7b9"/>
    ${C('path', 'd="M45 73Q50 70.5 55 73Q53.5 80 50 83Q46.5 80 45 73Z"', GOLD, true)}
    <ellipse cx="28.5" cy="77.5" rx="4.5" ry="2.6" fill="#f08c6e" opacity=".42"/>
    <ellipse cx="71.5" cy="77.5" rx="4.5" ry="2.6" fill="#f08c6e" opacity=".42"/>
    <path class="sweat" d="M80 44q-3.5 5.5 0 7.5q3.5-2 0-7.5z" fill="#9fd3f5" stroke="#6fb7e6" stroke-width=".8"/>
  </g>
  <g filter="url(#soft)">
    ${S('path', 'd="M22 85Q50 98 78 85Q81 90 78 95Q50 108 22 95Q19 90 22 85Z"')}
    <path d="M34 93.5q1 4 0 7M44 96.5q1 4 0 7M56 96.5q1 4 0 7M66 93.5q1 4 0 7" stroke="#000" stroke-opacity=".12" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <g class="ends">
      ${S('rect', 'x="55" y="95" width="9" height="19" rx="4.2" transform="rotate(10 59 95)"', true)}
      ${S('rect', 'x="62" y="95" width="8" height="15" rx="4" transform="rotate(-8 66 95)"', true)}
      ${S('ellipse', 'cx="60" cy="97" rx="5.5" ry="4.5"', true)}
    </g>
  </g>
  <g class="wing-r" filter="url(#soft)">${F('ellipse', 'cx="75" cy="101" rx="8" ry="15.5" transform="rotate(-14 75 101)"', WING)}</g>
</g></g>`
}

const PAGE = () => `
<g filter="url(#soft)">
  ${C('path', 'd="M93 62h26l11 11v48a3 3 0 0 1-3 3H93a3 3 0 0 1-3-3V65a3 3 0 0 1 3-3z"', '#fffdf8', true)}
  <path d="M119 62v8a3 3 0 0 0 3 3h8z" fill="#eadfcc"/>
  <g fill="#e3d5bf"><rect x="95" y="80" width="28" height="3" rx="1.5"/><rect x="95" y="87" width="22" height="3" rx="1.5"/><rect x="95" y="94" width="26" height="3" rx="1.5"/><rect x="95" y="108" width="18" height="3" rx="1.5"/><rect x="95" y="115" width="24" height="3" rx="1.5"/></g>
</g>`

const TERMINAL = (red: boolean) => `
<ellipse class="shadow" cx="110" cy="124" rx="26" ry="2.8"/>
<g filter="url(#soft)">
  ${C('rect', 'x="84" y="74" width="52" height="46" rx="7"', red ? '#3a2326' : '#2b2f3a')}
  <path d="M84 84v-3a7 7 0 0 1 7-7h38a7 7 0 0 1 7 7v3z" fill="${red ? '#e0473c' : '#3b4150'}"/>
  <circle cx="90.5" cy="79" r="1.6" fill="#f26b5b"/><circle cx="95.5" cy="79" r="1.6" fill="#f5c04f"/><circle cx="100.5" cy="79" r="1.6" fill="#5cc571"/>
  <path d="M90 94l4 3-4 3" stroke="${red ? '#ff9d92' : '#8fe3a5'}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <rect class="typed" x="97" y="95.3" width="28" height="3.6" rx="1.8" fill="#cfd5df"/>
  <rect class="cursor" x="127" y="94" width="2.4" height="6.2" rx=".6" fill="${red ? '#ff9d92' : '#8fe3a5'}"/>
  <rect x="90" y="105" width="22" height="3" rx="1.5" fill="#6b7385"/><rect x="90" y="111" width="14" height="3" rx="1.5" fill="#6b7385"/>
</g>
${red ? '<g class="badge"><circle cx="131" cy="74" r="8" fill="#e0473c" stroke="#fff" stroke-width="2"/><path d="M131 69.6v5.4" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="131" cy="78.4" r="1.4" fill="#fff"/></g>' : ''}`

const miniOwl = (cls: string, x: number, y: number, w: number) =>
  `<g class="mini ${cls}"><svg x="${x}" y="${y}" width="${w}" height="${w * 1.42}" viewBox="14 30 72 102">${owl()}</svg></g>`

const PROPS: Record<string, () => string> = {
  knock: () => `
<ellipse class="shadow" cx="111" cy="128" rx="28" ry="3"/>
<g class="folder" filter="url(#soft)">
  ${C('path', 'd="M88 70h15l5 6h25a3 3 0 0 1 3 3v44a3 3 0 0 1-3 3H88a3 3 0 0 1-3-3V73a3 3 0 0 1 3-3z"', '#ec9a2c')}
  ${C('rect', 'x="90" y="76" width="40" height="26" rx="2"', '#fffaf0')}
  <rect x="94" y="81" width="7" height="6" rx="1" fill="#f6b04a"/><rect x="104" y="82" width="20" height="2.4" rx="1.2" fill="#f6c27a"/><rect x="104" y="87" width="14" height="2.4" rx="1.2" fill="#f6c27a"/>
  ${C('path', 'd="M85 88a3 3 0 0 1 3-3h45a3 3 0 0 1 3 3v35a3 3 0 0 1-3 3H88a3 3 0 0 1-3-3z"', '#f9b847')}
  <rect x="91" y="92" width="18" height="3" rx="1.5" fill="#fff3d6"/>
</g>
<g class="impact" stroke="#e0782a" stroke-width="2.2" stroke-linecap="round" fill="none"><path d="M97 97l-1.5-5M101 98.5l3.5-4M103 103l5-1"/></g>`,
  read: () => `<ellipse class="shadow" cx="110" cy="126" rx="22" ry="2.6"/>${PAGE()}<rect class="hl" x="93" y="78" width="34" height="7" rx="2" style="fill:var(--scarf)" opacity=".3"/>`,
  search: () => `<ellipse class="shadow" cx="110" cy="126" rx="22" ry="2.6"/>${PAGE()}
<g class="glass"><circle cx="110" cy="88" r="9" fill="#fff" fill-opacity=".35" stroke="#5b4636" stroke-width="3"/><path d="M116.5 94.5l7 7" stroke="#5b4636" stroke-width="4.5" stroke-linecap="round"/><circle cx="107" cy="85" r="2.5" fill="#fff" opacity=".75"/></g>`,
  edit: () => `<ellipse class="shadow" cx="110" cy="126" rx="22" ry="2.6"/>${PAGE()}
<rect class="newline" x="95" y="101" width="24" height="3" rx="1.5" fill="#bfa98a"/>
<g class="pen"><g transform="rotate(35 95 102)">
  <path d="M95 102l-2.6-6h5.2z" fill="#f2c99a"/><path d="M95 102l-.9-2.2h1.8z" fill="#5b4636"/>
  ${C('rect', 'x="92.4" y="78" width="5.2" height="18" rx=".8"', '#f9c74f', true)}
  <rect x="92.4" y="76.4" width="5.2" height="1.8" fill="#b8bcc4"/><rect x="92.4" y="73" width="5.2" height="3.6" rx="1.6" fill="#e88b9a"/>
</g></g>`,
  create: () => `<ellipse class="shadow" cx="110" cy="126" rx="22" ry="2.6"/>
<g class="newpage">${PAGE()}<circle cx="127" cy="113" r="8" style="fill:var(--scarf)" stroke="#fff" stroke-width="2"/><path d="M127 109v8M123 113h8" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>
${star(87, 64, 'a')}${star(133, 58, 'b')}${star(136, 86, 'c')}`,
  plan: () => `<ellipse class="shadow" cx="110" cy="126" rx="23" ry="2.6"/>
<g filter="url(#soft)">
  ${C('rect', 'x="89" y="64" width="42" height="60" rx="5"', '#c98b55')}
  ${C('rect', 'x="93" y="70" width="34" height="50" rx="2.5"', '#fffdf8', true)}
  ${C('rect', 'x="102" y="60" width="16" height="8" rx="2.5"', '#9aa0ab', true)}
  ${[80, 93, 106].map((y) => `<rect x="97" y="${y}" width="7" height="7" rx="1.8" fill="none" stroke="#cbb89b" stroke-width="1.4"/><rect x="107" y="${y + 2}" width="16" height="3" rx="1.5" fill="#e3d5bf"/>`).join('')}
  ${[80, 93, 106].map((y, i) => `<path class="tick t${i + 1}" pathLength="1" d="M98 ${y + 3.6}l2.2 2.2 4.2-5.4" stroke="#3aa76d" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
</g>`,
  agent: () => `${miniOwl('m1', 84, 82, 24)}${miniOwl('m2', 109, 76, 27)}`,
  command: () => TERMINAL(false),
  admin: () => TERMINAL(true),
  web: () => `<ellipse class="shadow" cx="110" cy="128" rx="16" ry="2.6"/>
<g class="globe-float"><g filter="url(#soft)">
  <circle cx="110" cy="96" r="21" fill="#4f8fe6"/>
  <g clip-path="url(#globeclip)"><g class="lands" fill="#5cc571">
    ${[0, 42, 84].map((dx) => `<g transform="translate(${dx} 0)"><path d="M90 84q5-7 12-4t3 9-9 5-6-10z"/><path d="M106 98q6-3 9 2t-2 10-7-3 0-9z"/><path d="M118 80q5-2 7 2t-4 5-3-7z"/><path d="M94 108q4-1 5 3t-4 3-1-6z"/></g>`).join('')}
  </g></g>
  <circle cx="110" cy="96" r="21" fill="url(#clay)"/>
  <ellipse cx="110" cy="96" rx="9" ry="21" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/>
  <path d="M89 96h42" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/>
</g>
<g transform="translate(110 96) scale(1 .32) rotate(-12)"><g>
  <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2.6s" repeatCount="indefinite"/>
  <circle cx="30" cy="0" r="3.6" style="fill:var(--scarf)" transform="scale(1 3.1)"/>
</g></g></g>`,
  app: () => `<ellipse class="shadow" cx="114" cy="126" rx="22" ry="2.6"/>
<g filter="url(#soft)">${C('rect', 'x="116" y="80" width="18" height="34" rx="5"', '#efe6da')}
  <rect x="121.6" y="90" width="2.4" height="6" rx="1" fill="#6d5f56"/><rect x="126.6" y="90" width="2.4" height="6" rx="1" fill="#6d5f56"/><circle cx="125" cy="104" r="2" fill="#6d5f56"/></g>
<g class="plug">
  <path d="M80 124C92 124 88 98 104 97" stroke="#5b4636" stroke-width="3" fill="none" stroke-linecap="round"/>
  <g filter="url(#soft)">${C('rect', 'x="101" y="87" width="13" height="19" rx="4"', '#4f8fe6', true)}</g>
  <rect x="114" y="91" width="4" height="2.4" rx="1" fill="#b8bcc4"/><rect x="114" y="99.6" width="4" height="2.4" rx="1" fill="#b8bcc4"/>
</g>
<g class="zap" stroke="#f9c74f" stroke-width="2" stroke-linecap="round"><path d="M117 86v-5M111 88l-3-3M123 88l3-3"/></g>`,
  delete: () => `
<g class="drop"><g filter="url(#soft)">${C('path', 'd="M104 40h14l5 5v20a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2V42a2 2 0 0 1 2-2z"', '#fffdf8', true)}
  <rect x="106" y="50" width="12" height="2.4" rx="1.2" fill="#e3d5bf"/><rect x="106" y="55" width="9" height="2.4" rx="1.2" fill="#e3d5bf"/></g></g>
<ellipse class="shadow" cx="113" cy="127" rx="20" ry="2.6"/>
<g class="bin" filter="url(#soft)">
  ${C('path', 'd="M97 96h32l-3 27a3 3 0 0 1-3 3h-20a3 3 0 0 1-3-3z"', '#e0473c')}
  <path d="M106 102v18M113 102v18M120 102v18" stroke="#fff" stroke-opacity=".35" stroke-width="2.2" stroke-linecap="round"/>
  <g class="bin-lid">${C('rect', 'x="94" y="89" width="38" height="6" rx="3"', '#c9362c', true)}<rect x="107" y="85.5" width="12" height="4" rx="2" fill="#c9362c"/></g>
</g>`,
  push: () => `<ellipse class="shadow" cx="106" cy="127" rx="22" ry="2.6"/>
<g filter="url(#soft)" opacity=".9"><path d="M118 52a7 7 0 0 1 13 2 5 5 0 0 1 0 10h-16a5 5 0 0 1 3-12z" fill="#fff"/></g>
<path class="trail" d="M104 100Q116 84 132 58" stroke="#e0473c" stroke-width="1.8" fill="none" stroke-linecap="round"/>
<g filter="url(#soft)">
  ${C('path', 'd="M87 102h11l4 4h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H87a3 3 0 0 1-3-3v-18a3 3 0 0 1 3-3z"', '#f9b847')}
  <path d="M92 114l-3 3 3 3M100 114l3 3-3 3" stroke="#c97b14" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<g class="plane"><g filter="url(#soft)">
  <path d="M96 102l22-9-8 19-4-6z" fill="#fff" stroke="#c9d6ea" stroke-width=".8" stroke-linejoin="round"/>
  <path d="M106 106l12-13-10 9z" fill="#d6e2f4"/>
</g></g>`,
  other: () => `<g class="bubble" filter="url(#soft)">
  ${C('path', 'd="M94 64h30a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8h-14l-9 8 2-8h-9a8 8 0 0 1-8-8V72a8 8 0 0 1 8-8z"', '#fffdf8')}
  <text x="109" y="90" text-anchor="middle" font-family="-apple-system, system-ui, sans-serif" font-weight="800" font-size="22" style="fill:var(--scarf)">?</text>
</g>`,
}

/* ------------------------------------------------------------------ */
/* What the owl says out loud                                          */
/* ------------------------------------------------------------------ */

const OPENER: Record<OwlRisk, string> = {
  green: 'Quick one.',
  amber: 'Knock knock.',
  red: 'Careful!',
}
const CLOSER: Record<OwlRisk, string> = {
  green: '',
  amber: ' Have a look.',
  red: ' Please look closely.',
}

/** A short spoken line: the opener, who wants what, and how careful to be. Never the path or command. */
export function spokenLine(ask: OwlAsk): string {
  const what = ask.head.charAt(0).toLowerCase() + ask.head.slice(1)
  return `${OPENER[ask.risk]} Claude ${what}.${CLOSER[ask.risk]}`
}

/** The recorded clip for a spoken line: `voice/<voice>/<line as a slug>.wav`. */
export function voiceClip(line: string, name: OwlVoice = 'heart'): string {
  return `voice/${name}/${line.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.wav`
}

let speaking: AbortController | null = null

function hush() {
  speaking?.abort('the ask settled')
  speaking = null
}

async function say($: EngineInterface, ask: OwlAsk) {
  hush()
  const stop = new AbortController()
  speaking = stop
  const line = spokenLine(ask)
  try {
    // A natural voice, recorded ahead of time for every line the owl can say.
    await $.audio.play({ asset: voiceClip(line, await read($, voiceName)) }, { signal: stop.signal })
  } catch {
    if (stop.signal.aborted) return
    try {
      // No recording for this line, or no player here: the system voice says it.
      await $.audio.speak(line, { signal: stop.signal })
    } catch {
      // Cut off, or no synthesizer here: the card still shows.
    }
  } finally {
    if (speaking === stop) speaking = null
  }
}

/** One self-contained animated SVG of the owl acting out the ask. */
export function owlSvg(ask: OwlAsk): string {
  const draw = PROPS[ask.scene] ?? PROPS.other
  const props = draw ? draw() : ''
  const worried = ask.risk === 'red' ? ' worried' : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140" width="140" height="140" class="s-${ask.scene}${worried}" style="--scarf:${RISK[ask.risk].scarf}">${STYLE}${DEFS}<g clip-path="url(#card)"><rect width="140" height="140" fill="url(#${ask.risk === 'red' ? 'stage-red' : 'stage'})"/>${props}${owl()}</g></svg>`
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

async function clear($: EngineInterface, tool?: string) {
  const ask = await read($, current)
  if (ask && (!tool || ask.tool === tool)) {
    hush()
    await update($, current, () => null)
  }
}

export const register: Register = (on) => {
  // Bring back the person's always-speak choice from earlier sessions.
  on('session.start', async ($, e, next) => {
    const saved = await $.store.get(VOICE_KEY)
    await update($, voice, () => saved === true)
    const savedName = await $.store.get(VOICE_NAME_KEY)
    await update($, voiceName, () => (isVoice(savedName) ? savedName : 'heart'))
    return next(e)
  })

  // The app is about to ask the person: put the owl up. Watches only, never decides.
  on('classic.PermissionRequest', async ($, e, next) => {
    const ask = describe(e.tool_name, e.tool_input, e.cwd)
    await update($, current, () => ask)
    if (await read($, voice)) void say($, ask)
    return next(e)
  })

  // Allowed: the call is about to run, so the owl steps away.
  on('classic.PostToolUse', async ($, e, next) => {
    await clear($, e.tool_name)
    return next(e)
  })

  // Refused (or finished): the call has settled.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    await clear($, e.tool)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    await clear($)
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    await clear($)
    return next(e)
  })

  // Desktop and other drawing surfaces: the owl card in the band right above the prompt,
  // where the app's own permission request shows.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const ask = await read($, current)
    if (!ask) return next(e)
    const isVoiceOn = await read($, voice)
    const chosen = await read($, voiceName)

    const els = $.ui.resolve(e)
    const { Box, Text, Button } = els
    const Svg = 'Svg' in els ? els.Svg : undefined
    const risk = RISK[ask.risk]

    const { Select } = els
    const pickVoice = async (id: string) => {
      if (!isVoice(id)) return
      await $.store.set(VOICE_NAME_KEY, id)
      await update($, voiceName, () => id)
      await say($, ask)
    }
    const toggleVoice = async () => {
      const isOn = !isVoiceOn
      await $.store.set(VOICE_KEY, isOn)
      await update($, voice, () => isOn)
      if (isOn) await say($, ask)
      else hush()
    }

    return (
      <Box
        flexDirection="row"
        alignItems="center"
        gap={2}
        borderStyle="round"
        borderColor={risk.theme}
      >
        {Svg ? (
          <Svg
            key="owl"
            source={owlSvg(ask)}
            alt={`An owl acting out: ${ask.head}`}
            width={112}
            height={112}
          />
        ) : (
          <Text color={risk.theme}>🦉</Text>
        )}
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Box flexDirection="row" gap={1}>
            <Text bold color={risk.theme}>
              {ask.risk === 'red' ? '⚠ ' : ''}{risk.label}
            </Text>
            <Text dimColor>· Claude</Text>
          </Box>
          <Text bold>{ask.head}</Text>
          {ask.target ? <Text dimColor wrap="truncate-end">{ask.target}</Text> : null}
          <Box flexDirection="row" alignItems="center" gap={1} marginTop={1}>
            <Button key="hear" variant="secondary" onPress={() => say($, ask)}>
              ▶ Speak
            </Button>
            <Select
              key="voice-pick"
              label="Voice"
              value={chosen}
              options={VOICES.map((v) => ({ value: v.id, label: v.label }))}
              onSelect={(id) => void pickVoice(id)}
            />
            <Box flexGrow={1} />
            <Button key="voice" variant="secondary" dimColor={!isVoiceOn} onPress={toggleVoice}>
              {isVoiceOn ? 'Auto-speak: On' : 'Auto-speak: Off'}
            </Button>
          </Box>
        </Box>
      </Box>
    )
  })
}
