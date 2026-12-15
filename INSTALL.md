# Installing whos-there

These steps are written so a person **or a coding agent** can follow them in order.
If you are an agent: do each step, check its result, and stop to ask the user if a check fails.
Do not change any permission settings while installing.

## 1. Check Node.js

```bash
node --version
```

You need version 18 or newer. If Node is missing or older, ask the user to install it from https://nodejs.org and stop here.

## 2. Check that whos-there runs

From the root of this repository:

```bash
npm test
node cli/whos-there.js demo --no-open --delay 300
```

The tests should all pass and the demo should print `Playing 16 scenes`.

## 3. Connect it to the agent

Pick **one** option.

### Option A: Claude Code plugin (recommended)

Run these inside Claude Code, using the path of this repository on disk:

```text
/plugin marketplace add /absolute/path/to/whos-there
/plugin install whos-there@whos-there
```

Or from a terminal:

```bash
claude plugin marketplace add /absolute/path/to/whos-there
claude plugin install whos-there@whos-there
```

The plugin registers its own hooks. Nothing else needs editing.

### Option B: Manual hooks (no plugin system)

Add the following to the user's Claude Code settings file (`~/.claude/settings.json`), merging it with any `hooks` that are already there. **Do not remove existing hooks.**
Replace `/absolute/path/to/whos-there` with the real path of this repository.

```json
{
  "hooks": {
    "SessionStart":      [{ "hooks": [{ "type": "command", "command": "node /absolute/path/to/whos-there/cli/whos-there.js hook --agent claude" }] }],
    "PreToolUse":        [{ "matcher": "*", "hooks": [{ "type": "command", "command": "node /absolute/path/to/whos-there/cli/whos-there.js hook --agent claude" }] }],
    "PermissionRequest": [{ "matcher": "*", "hooks": [{ "type": "command", "command": "node /absolute/path/to/whos-there/cli/whos-there.js hook --agent claude" }] }],
    "PostToolUse":       [{ "matcher": "*", "hooks": [{ "type": "command", "command": "node /absolute/path/to/whos-there/cli/whos-there.js hook --agent claude" }] }],
    "Notification":      [{ "matcher": "permission_prompt|idle_prompt", "hooks": [{ "type": "command", "command": "node /absolute/path/to/whos-there/cli/whos-there.js hook --agent claude" }] }],
    "Stop":              [{ "hooks": [{ "type": "command", "command": "node /absolute/path/to/whos-there/cli/whos-there.js hook --agent claude" }] }]
  }
}
```

On Windows, use forward slashes or escaped backslashes in the path.

### Option C: Another agent

See [adapters/README.md](adapters/README.md).

## 4. Open the viewer

```bash
node cli/whos-there.js open
```

This opens the owl in a small pop-up window (or at http://127.0.0.1:7357 in a browser tab). Start a new agent session: the owl waves when the session starts, then acts out each action.

## 5. Tell the user

Tell the user:

- the viewer address, http://127.0.0.1:7357
- that whos-there only watches and never approves or blocks anything
- that `WHOS_THERE_DISABLE=1` turns it off without uninstalling

## Uninstall

- Plugin: `/plugin uninstall whos-there@whos-there`, then optionally `/plugin marketplace remove whos-there`.
- Manual hooks: remove the entries that mention `whos-there.js` from the settings file.
- Stop a running viewer by closing the process listening on port 7357, or restart the computer.
