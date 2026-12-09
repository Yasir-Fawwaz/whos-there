---
name: open
description: Open the whos-there owl viewer in the browser, or play its demo. Use when the user asks to see, open, show or test the owl / permission visualizer.
---

Run this from any folder:

```bash
node "${CLAUDE_PLUGIN_ROOT}/cli/whos-there.js" open
```

It starts the local viewer if it is not running and opens it in the default browser. Tell the user the address it prints.

If the user wants to see every scene, run the demo instead:

```bash
node "${CLAUDE_PLUGIN_ROOT}/cli/whos-there.js" demo
```
