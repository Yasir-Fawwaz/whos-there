# Adapters: connecting other agents

The owl does not care which agent is talking to it. It needs small **events**.

## The event

```json
{
  "agent": "codex",
  "phase": "ask",
  "kind": "delete",
  "target": "rm -rf dist",
  "outside": false,
  "project": "my-app"
}
```

| Field | Values | Meaning |
| --- | --- | --- |
| `agent` | any short name | Picks the scarf colour and the name shown. `claude`, `codex`, `gpt`, `gemini`, `cursor`, `copilot`, `opencode` and `aider` have set colours; other names get a stable colour. |
| `phase` | `start` `pre` `ask` `post` `idle` | Session started · working · **asking permission** · finished · waiting for the user |
| `kind` | `read` `search` `write` `create` `delete` `command` `web` `tool` `agent` `other` | Which scene to play |
| `target` | short text | Shown under the title. Keep it short and never include secrets. Max 96 characters. |
| `outside` | `true` / `false` | `true` plays the knocking scene: the action reaches outside the project |
| `project` | short text | Shown in the header |

## Three ways to send it

**1. The CLI** (starts the viewer if needed):

```bash
node cli/whos-there.js emit --agent codex --phase ask --kind command --target "npm test"
```

**2. HTTP**:

```bash
curl -X POST http://127.0.0.1:7357/event \
  -H 'Content-Type: application/json' \
  -d '{"agent":"my-agent","phase":"pre","kind":"read","target":"src/app.js"}'
```

**3. Pipe a Claude Code style payload** (if your agent's hooks send `hook_event_name`, `tool_name`, `tool_input` and `cwd`, the built-in classifier handles it):

```bash
echo "$PAYLOAD" | node cli/whos-there.js hook --agent my-agent
```

## Writing an adapter

An adapter is usually a tiny script that your agent runs from its own hook or notification setting. It should:

1. Read whatever your agent provides about the action.
2. Map it to a `kind` and `phase`.
3. Send one event, then exit with status 0 and no output, quickly, even on errors.

Please add new adapters to this folder as `adapters/<agent-name>/` with a short README showing the agent-side configuration, and a test if the mapping is not trivial. See [CONTRIBUTING.md](../CONTRIBUTING.md).
