<div align="center">

<img src="docs/assets/demo.gif" alt="An owl acting out what an AI coding agent is asking to do: knocking on a folder door, reading a page, running a command, throwing a file in the bin" width="440">

# whos-there 🦉

**Knock knock. Who's there? Your AI agent, asking to do something.**

An owl that shows, in plain pictures, what your AI coding agent is doing and asking permission for.<br>
Built for people who don't read terminal output all day.

[Install](#install) · [Scenes](#what-the-owl-shows) · [Other agents](#works-with-other-agents) · [Privacy](#privacy) · [Contributing](CONTRIBUTING.md)

</div>

---

## Why

Coding agents ask before they touch your machine: *"Allow Bash: `rm -rf build/`?"*
If you are a developer, that is clear. If you are a designer, a student, a manager or just new, it is a wall of jargon, and people end up clicking **Yes** to everything.

**whos-there** puts a small window next to your agent. Every time the agent wants to do something, an owl acts it out:

- it **knocks on a door** when the agent wants a folder outside your project
- it **throws a page in the bin** when something is about to be deleted
- it **types at a terminal** when a command is about to run
- it **spins a globe** when the agent wants to go on the internet

The card glows **amber** for things worth a second look and **red** for deletes, so you know when to slow down.

It only watches. It never approves, denies or changes anything your agent does.

## Install

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing else to install: whos-there has no dependencies.

### Claude Code (plugin)

Inside Claude Code:

```text
/plugin marketplace add <owner>/whos-there
/plugin install whos-there@whos-there
```

Replace `<owner>/whos-there` with the GitHub path of this repository (or of your fork).
Then start a new session and open the owl:

```text
/whos-there:open
```

The viewer runs at <http://127.0.0.1:7357>. Keep it in a small browser window beside your terminal.

### Let your agent install it

Clone this repository, open the folder in your coding agent and say:

> Install whos-there by following INSTALL.md

[INSTALL.md](INSTALL.md) is written so an agent can follow it step by step, including a manual setup that does not use the plugin system.

### Try it without an agent

```bash
node cli/whos-there.js demo
```

This opens the viewer and plays every scene. Or open `viewer/index.html` straight from disk for an offline demo.

## What the owl shows

| Scene | When | Card |
| --- | --- | --- |
| <img src="docs/assets/scene-knock.gif" width="200" alt="Owl knocking on a door"> | **Knocking**: the agent wants a file or folder **outside your project** | amber |
| <img src="docs/assets/scene-read.gif" width="200" alt="Owl reading a page"> | **Reading** a file | calm |
| <img src="docs/assets/scene-write.gif" width="200" alt="Owl watching a pencil write"> | **Editing** a file | calm |
| <img src="docs/assets/scene-create.gif" width="200" alt="A new page pops up"> | **Creating** a new file | calm |
| <img src="docs/assets/scene-delete.gif" width="200" alt="A page falls into a red bin"> | **Deleting** something (`rm`, `git clean`, `git reset --hard` …) | red |
| <img src="docs/assets/scene-command.gif" width="200" alt="Owl typing at a terminal"> | **Running a command** | amber |
| <img src="docs/assets/scene-web.gif" width="200" alt="A spinning globe"> | **Going on the internet** (web fetch, search, `curl`) | amber |
| <img src="docs/assets/scene-tool.gif" width="200" alt="A plug going into a socket"> | **Using a connected app** (MCP tools) | calm |
| <img src="docs/assets/scene-search.gif" width="200" alt="A magnifying glass"> | **Searching** your files | calm |
| <img src="docs/assets/scene-agent.gif" width="200" alt="Little owls hopping"> | **Starting a helper agent** | calm |
| <img src="docs/assets/scene-idle.gif" width="200" alt="Sleepy owl"> | **Waiting for you** | calm |

When the agent is **asking for permission**, a question bubble appears over the owl and the card pulses. When it is just working, the owl acts the scene out quietly.

The owl wears a scarf in a colour for each agent (orange for Claude, green for Codex, blue for Gemini and so on), so you can tell several agents apart in one window. Any other name gets a stable colour of its own.

## How it works

```
 agent hook ──stdin──▶ whos-there hook ──HTTP──▶ local server ──SSE──▶ viewer (browser)
                       (classifies the action,     127.0.0.1 only
                        keeps only a short label)
```

1. The agent runs `whos-there hook` before and after each tool call, when it asks for permission, and when it goes idle.
2. The hook turns the agent's JSON into a tiny event: *who*, *what kind of action*, *a short label* such as `src/app.js` or `npm test`, and whether it is outside the project.
3. A small local server passes the event to the viewer page, which plays the matching scene.

The hook always exits immediately with no output, so it cannot slow down, block or approve anything.

## Works with other agents

whos-there is not tied to one agent. Anything that can run a command or send an HTTP request can drive the owl:

```bash
whos-there emit --agent codex --phase ask --kind delete --target "rm -rf dist"
```

```bash
curl -X POST http://127.0.0.1:7357/event \
  -H 'Content-Type: application/json' \
  -d '{"agent":"gemini","phase":"ask","kind":"web","target":"docs.example.com"}'
```

See [adapters/README.md](adapters/README.md) for the event format and how to write an adapter. Adapters for more agents are very welcome.

## Privacy

- Everything stays on your computer. The server only listens on `127.0.0.1` and refuses requests from other websites.
- No accounts, no analytics, no network calls.
- whos-there never reads your files. It only sees what the agent is about to do and keeps a short label: a path relative to your project (or starting with `~`), a shortened command, or a website's domain name.
- Your prompts and the agent's replies are never sent to it.

## Settings

| Variable | Default | What it does |
| --- | --- | --- |
| `WHOS_THERE_PORT` | `7357` | Port for the local viewer |
| `WHOS_THERE_OPEN` | off | Set to `1` to open the viewer when a session starts |
| `WHOS_THERE_DISABLE` | off | Set to `1` to silence the hooks without uninstalling |

In the viewer, the 🔇 button turns on a soft knock sound for permission requests.

## Commands

```text
whos-there open      start the viewer and open it in your browser
whos-there demo      play every scene
whos-there status    is the viewer running?
whos-there serve     run the viewer in the foreground
whos-there emit …    send an event by hand
```

Without a global install, run them as `node cli/whos-there.js <command>`.

## Development

```bash
npm test                 # unit tests, no dependencies
node cli/whos-there.js serve
node cli/whos-there.js demo --no-open
```

The whole viewer is one file, [`viewer/index.html`](viewer/index.html): SVG and CSS animations, no build step.
Open `viewer/index.html?scene=delete&phase=ask&agent=claude` to look at a single scene.

## Not affiliated

whos-there is an independent open-source project. It is not made by, endorsed by or affiliated with Anthropic, OpenAI, Google or any other agent maker. Product names are used only to say which tools it works with. The owl is an original character.

## License

[MIT](LICENSE)
