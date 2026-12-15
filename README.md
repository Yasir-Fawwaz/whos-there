<div align="center">

<img src="docs/assets/demo.gif" alt="A small pop-up where a clay owl acts out what an AI coding agent is asking to do: knocking on a folder, editing a page, typing a command, spinning a globe, dropping a page in a red bin" width="420">

# whos-there 🦉

**Knock knock. Who's there? Your AI agent, asking to do something.**

A friendly owl that explains, in pictures and in plain spoken English, what your AI coding agent wants to do,<br>
and how careful you should be before you say yes.

![License: MIT](https://img.shields.io/badge/license-MIT-green)
![Node 18+](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
![Dependencies: none](https://img.shields.io/badge/dependencies-0-blue)
![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-d97757)
![Works offline](https://img.shields.io/badge/works-offline-lightgrey)

[What it is](#what-it-is) · [Who it's for](#who-its-for) · [Install](#install) · [Voice mode](#voice-mode) · [How it works](#how-it-works) · [Project structure](#project-structure) · [Privacy](#privacy-and-safety)

</div>

---

## What it is

AI coding agents such as Claude Code stop and ask before they touch your computer:

> *Allow Bash: `rm -rf dist`?*

For a developer that's clear. For a designer, a student, a product manager or anyone new to coding, it's jargon. People end up pressing **Yes** to everything, including the things they should have read.

**whos-there** puts a small owl next to every one of those questions. The owl:

1. **Shows** what the agent wants to do, with a short animated scene (editing a page, typing a command, spinning a globe, dropping a file in a bin).
2. **Says it in plain English**: "Wants to delete files", not `rm -rf`.
3. **Tells you how careful to be** with a colour: green, orange or red.
4. **Can read it out loud**, in a natural voice, so you don't even have to be looking.

It only explains. It never approves, denies or changes anything the agent does. You still answer in the agent's own prompt.

<div align="center">
<img src="docs/assets/in-app-card.png" alt="Three owl cards inside Claude Code: a green 'Routine' card for editing a file, an orange 'Have a look' card for running a command, and a red 'Look carefully' card for deleting files. Each card has a Speak button, a voice picker and an Auto-speak switch. Claude's own Allow / Deny prompt sits underneath." width="660">
<br><sub>The owl card inside Claude Code, in its three colours. You still answer in Claude's own prompt below it.</sub>
</div>

## Who it's for

| Who | How whos-there helps |
| --- | --- |
| **People new to coding**: students, career-switchers, people building their first app with AI | Turns permission prompts into something you can read at a glance, so you learn what the agent is actually doing instead of clicking Yes blindly. |
| **Designers, PMs and other non-developers** who use AI agents | No terminal knowledge needed. The colour and the picture tell you whether this is routine or something to stop and think about. |
| **Busy developers** running long agent sessions | Auto-speak announces each request out loud, so you can work in another window and only look when the owl says *"Careful!"*. |
| **People who prefer listening, or find dense text hard to read** | Every request is spoken in a short, natural sentence, alongside large, clear visuals and colours. |
| **Teachers and workshop leaders** | A visual way to show a room full of people what an AI agent is doing, step by step. |
| **Teams running several agents** | Each card says which agent is asking (Claude, Codex, Gemini …), so you can tell them apart. |

## The three colours

| | Colour | Meaning | Examples |
| --- | --- | --- | --- |
| 🟢 | **Routine** | Normal work inside your project. Glance and continue. | Reading, editing or creating a file, searching, starting a helper agent, approving a plan |
| 🟠 | **Have a look** | Read what it says before you answer. | Running a command, going online, using a connected app, anything **outside your project folder** |
| 🔴 | **Look carefully** | Could be hard to undo, or sends your work off your computer. The card turns red and the owl looks worried. | Deleting files, `git push`, publishing or deploying, `sudo` and system installs, `curl … \| sh` |

## Features

- **In-app owl card** right above the message box in Claude Code (desktop app, VS Code, mobile), every time Claude asks for permission.
- **Voice mode** with three natural voices, a Speak button and an optional Auto-speak. Details [below](#voice-mode).
- **Pop-up viewer**: a small window you can park next to your terminal that acts out everything the agent does, not just the questions.
- **More than a dozen animated scenes**: a hand-made SVG and CSS clay owl, no video files.
- **Works with any agent**: Claude Code is built in; anything that can run a command or send an HTTP request can drive the owl.
- **Private by design**: runs only on your computer, no accounts, no analytics, no network calls.
- **No dependencies**: plain Node.js 18+, nothing to `npm install`.

## Install

### What you need

- [Node.js](https://nodejs.org) 18 or newer
- [Claude Code](https://claude.com/claude-code) for the plugin and the in-app card. Other agents can use the pop-up viewer (see [Works with other agents](#works-with-other-agents)).

### Option 1: Claude Code plugin (recommended)

Inside Claude Code, type:

```text
/plugin marketplace add <owner>/whos-there
/plugin install whos-there@whos-there
```

Replace `<owner>/whos-there` with the GitHub path of this repository (or of your fork).

Start a new session. That's it: the next time Claude asks for permission, the owl card appears above the message box.

To also open the pop-up viewer:

```text
/whos-there:open
```

### Option 2: Let your agent install it

Clone this repository, open the folder in your coding agent and say:

> Install whos-there by following INSTALL.md

[INSTALL.md](INSTALL.md) is written so an agent can follow it step by step, including a manual setup that doesn't use the plugin system.

### Option 3: Just try it

No agent needed:

```bash
git clone https://github.com/<owner>/whos-there.git
cd whos-there
node cli/whos-there.js demo
```

This opens the viewer and plays every scene. You can also open `viewer/index.html` straight from disk.

### Uninstall

```text
/plugin uninstall whos-there@whos-there
```

To pause it without uninstalling, set `WHOS_THERE_DISABLE=1`.

## Using it

### The owl card in Claude Code

Whenever Claude stops to ask, a card appears above the message box with:

- the **colour and label** (Routine, Have a look, Look carefully) and which agent is asking
- **what it wants**, in plain words, such as *Wants to run a command*
- **the detail**, such as `npm test` or `src/app.js`, shortened and with your home folder hidden as `~`
- the **voice row**: Speak, Voice and Auto-speak

Answer in Claude Code's own prompt as usual; the card disappears once you have answered. In the desktop app, VS Code and mobile you see the animated owl; in a plain terminal the card shows a 🦉 in place of the picture.

### Voice mode

The owl can speak each request in a short, friendly sentence:

| Colour | What the owl says |
| --- | --- |
| 🟢 | *"Quick one. Claude wants to edit a file."* |
| 🟠 | *"Knock knock. Claude wants to run a command. Have a look."* |
| 🔴 | *"Careful! Claude wants to delete files. Please look closely."* |

On the card:

- **▶ Speak**: hear the current request.
- **Voice**: choose **Heart**, **Bella** or **Michael**. Your choice plays straight away so you can compare.
- **Auto-speak**: when on, every new request is read aloud automatically. It's off by default.

Your voice and Auto-speak choices are remembered between sessions.

**Why it helps:** you don't have to watch the screen. Leave the agent running, do something else, and listen for the tone. *"Quick one"* means carry on; *"Careful!"* means come back and read.

**Private by design:** the owl never reads out file paths, commands or your code, only the type of request. The voices are recordings that ship with the plugin, made with the open-source [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) text-to-speech model. Nothing is sent to a speech service, and it works offline. If a recording is missing, your computer's own voice is used instead.

### The pop-up viewer

`/whos-there:open` (or `whos-there open`) opens a small window, about 400 × 240, that you can park beside your terminal. It shows everything the agent does, not just the questions:

- an animated scene for each action, with a grey **Working** tag while the agent works
- a happy hop when it finishes, and a sleepy owl while it waits for you
- **🔇 Sound** for a soft knock on each request, and **Recent** for the last 30 requests

If Chrome, Edge, Brave or Chromium is installed it opens as a borderless app window; otherwise it opens in a normal browser tab at <http://127.0.0.1:7357>.

## All the scenes

**🟢 Routine**

| Scene | When |
| --- | --- |
| <img src="docs/assets/scene-edit.gif" width="270" alt="A pencil writes a new line on a page"> | **Editing** a file |
| <img src="docs/assets/scene-create.gif" width="270" alt="A new page pops up with sparkles"> | **Creating** a new file |
| <img src="docs/assets/scene-read.gif" width="270" alt="A highlight moves down a page"> | **Reading** a file |
| <img src="docs/assets/scene-search.gif" width="270" alt="A magnifying glass over a page"> | **Searching** your files |
| <img src="docs/assets/scene-agent.gif" width="270" alt="Two little owls hop"> | **Starting a helper agent** |
| <img src="docs/assets/scene-plan.gif" width="270" alt="Boxes on a clipboard get ticked"> | **Approving a plan** |

**🟠 Have a look**

| Scene | When |
| --- | --- |
| <img src="docs/assets/scene-knock.gif" width="270" alt="The owl knocks on a folder"> | **Knocking**: a file or folder **outside your project** |
| <img src="docs/assets/scene-command.gif" width="270" alt="The owl types at a terminal"> | **Running a command** |
| <img src="docs/assets/scene-web.gif" width="270" alt="A spinning globe"> | **Going online** (web fetch, web search, `curl`) |
| <img src="docs/assets/scene-app.gif" width="270" alt="A plug goes into a socket"> | **Using a connected app** (MCP tools) |

**🔴 Look carefully**

| Scene | When |
| --- | --- |
| <img src="docs/assets/scene-delete.gif" width="270" alt="A page drops into a red bin, the owl looks worried"> | **Deleting** something (`rm`, `git clean`, `git reset --hard` …) |
| <img src="docs/assets/scene-push.gif" width="270" alt="A paper plane flies out of a folder"> | **Sending your code online** (`git push`, `npm publish`, deploys) |
| <img src="docs/assets/scene-admin.gif" width="270" alt="A red terminal with a warning badge"> | **Admin or system changes** (`sudo`, global or system installs, `curl … \| sh`) |

**While waiting**

<img src="docs/assets/scene-idle.gif" width="270" alt="A sleepy owl with floating z's">

## How it works

whos-there has two parts that share the same rules for "what kind of request is this, and how risky is it".

```mermaid
flowchart LR
    A["AI agent<br/>(Claude Code, Codex, Gemini …)"] -- "hook: what it is<br/>about to do" --> H["whos-there hook<br/>classifies it, keeps<br/>only a short label"]
    H -- "HTTP, 127.0.0.1 only" --> S["Local server"]
    S -- "live stream" --> V["Pop-up viewer<br/>animated owl"]
    A -- "permission request" --> C["In-app owl card<br/>inside Claude Code"]
    C --> VO["Voice<br/>pre-recorded clips"]
```

**1. The in-app card** (Claude Code only). Claude Code loads [`hooks/owl.tsx`](hooks/owl.tsx), a small module that listens for permission requests. It works out the type and risk of the request, draws the card above the message box, and plays the matching voice clip if you asked for one. It goes away as soon as the request is answered.

**2. The pop-up viewer** (any agent):

1. The agent runs `whos-there hook` before and after each tool call, when it asks for permission, and when it goes idle.
2. The hook turns the agent's message into a tiny event: *which agent*, *what kind of action*, *a short label* such as `src/app.js` or `npm test`, and whether it is outside the project.
3. A small local server passes the event to the viewer page, which plays the matching scene.

The hook always exits immediately and prints nothing, so it can't slow down, block or approve anything.

### How a request is classified

| The agent wants to … | Kind | Colour |
| --- | --- | --- |
| read, search, edit or create a file in your project | `read` · `search` · `write` · `create` | 🟢 |
| start a helper agent, or start work on an approved plan | `agent` · `plan` | 🟢 |
| touch a file or folder **outside** your project | knock | 🟠 |
| run a command, go online, use a connected app | `command` · `web` · `tool` | 🟠 |
| delete (`rm`, `git clean`, `git reset --hard`, `Remove-Item` …) | `delete` | 🔴 |
| publish (`git push`, `npm publish`, `docker push`, deploys) | `push` | 🔴 |
| change the system (`sudo`, global installs, `brew install`, `curl … \| sh`) | `admin` | 🔴 |

The rules live in [`lib/classify.js`](lib/classify.js) and are covered by tests.

## Project structure

```text
whos-there/
├── .claude-plugin/        Plugin manifest, marketplace entry and icon for Claude Code
├── hooks/
│   ├── hooks.json         Tells Claude Code which hooks and modules to load
│   └── owl.tsx            The in-app owl card: classification, owl drawing, voice
├── types/index.d.ts       Types for the card's saved settings (voice, auto-speak)
├── voice/                 Pre-recorded voice lines: heart/, bella/, michael/
├── cli/whos-there.js      Command line: hook, open, demo, status, serve, emit
├── lib/
│   ├── classify.js        Turns an agent's request into a kind, a risk and a short label
│   ├── server.js          Tiny local server (127.0.0.1 only) that streams events
│   └── config.js          Port and settings from environment variables
├── viewer/index.html      The pop-up viewer: one file, SVG and CSS animations
├── skills/open/           The /whos-there:open command
├── adapters/              How to connect other agents
├── test/                  Unit tests (classifier, server) and in-app card tests
├── scripts/
│   ├── record_gifs.py     Records the README GIFs
│   └── voice/             Script and line list for re-recording the voices
├── prototype/             Design sketches used while building the owl and the card
└── docs/assets/           README images and GIFs
```

## Works with other agents

whos-there isn't tied to one agent. Anything that can run a command or send an HTTP request can drive the pop-up owl:

```bash
whos-there emit --agent codex --phase ask --kind delete --target "rm -rf dist"
```

```bash
curl -X POST http://127.0.0.1:7357/event \
  -H 'Content-Type: application/json' \
  -d '{"agent":"gemini","phase":"ask","kind":"web","target":"docs.example.com"}'
```

See [adapters/README.md](adapters/README.md) for the event format and how to write an adapter. Ready-made adapters for more agents are very welcome. The in-app card and voice are currently Claude Code only.

## Privacy and safety

- **Stays on your computer.** The server only listens on `127.0.0.1` and refuses requests from other websites.
- **No accounts, no analytics, no network calls.** The voices are bundled recordings; nothing goes to a speech service.
- **Never reads your files.** It only sees what the agent is about to do, and keeps a short label: a path relative to your project (or starting with `~`), a shortened command, or a website's domain name.
- **Never sees your conversation.** Your prompts and the agent's replies are never sent to it.
- **Never decides for you.** It can't approve, deny or change anything. If whos-there breaks, your agent carries on as normal.

## Settings

| Variable | Default | What it does |
| --- | --- | --- |
| `WHOS_THERE_PORT` | `7357` | Port for the local viewer |
| `WHOS_THERE_OPEN` | off | Set to `1` to open the pop-up viewer when a session starts |
| `WHOS_THERE_DISABLE` | off | Set to `1` to silence the hooks without uninstalling |
| `WHOS_THERE_WINDOW` | pop-up | Set to `tab` to open a normal browser tab instead of the pop-up window |

Voice and Auto-speak are set on the owl card itself and remembered for you.

## Commands

```text
whos-there open      start the viewer and open the pop-up window
whos-there demo      play every scene
whos-there status    is the viewer running?
whos-there serve     run the viewer in the foreground
whos-there emit …    send an event by hand
```

Without a global install, run them as `node cli/whos-there.js <command>`.

## Development

```bash
npm test                 # classifier and server unit tests, no dependencies
npm run test:owl         # the in-app owl card (needs Claude Code installed)
node cli/whos-there.js serve
node cli/whos-there.js demo --no-open
```

- The pop-up viewer is one file, [`viewer/index.html`](viewer/index.html), with no build step. Open `viewer/index.html?scene=delete&phase=ask&agent=claude` to look at a single scene.
- The in-app card is [`hooks/owl.tsx`](hooks/owl.tsx). Claude Code loads it through `hooks/hooks.json`; no build step either.
- The voice lines are listed in [`scripts/voice/lines.json`](scripts/voice/lines.json). If you change a line, [`scripts/voice/record.py`](scripts/voice/record.py) records it again with [Kokoro](https://github.com/thewh1teagle/kokoro-onnx).

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to propose changes and [CHANGELOG.md](CHANGELOG.md) for what's new.

### Built with

| Area | Technology |
| --- | --- |
| Agent integration | Claude Code hooks and plugin system; a hooks module written in TypeScript/TSX |
| Runtime | Node.js 18+, standard library only (`http`, server-sent events) |
| Graphics | Hand-made SVG with CSS animation and SVG lighting filters for the clay look |
| Voice | Kokoro-82M neural text-to-speech, recorded ahead of time as 24 kHz WAV clips |
| Tests | `node:test` for the core, Claude Code's plugin test kit for the in-app card |

## Credits

The owl's voices were made with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), voices `af_heart`, `af_bella` and `am_michael`.

## Not affiliated

whos-there is an independent open-source project. It isn't made by, endorsed by or affiliated with Anthropic, OpenAI, Google or any other agent maker. Product names are used only to say which tools it works with. The owl is an original character.

## License

[MIT](LICENSE) © whos-there contributors
