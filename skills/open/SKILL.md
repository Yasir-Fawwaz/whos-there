---
name: open
description: Open the whos-there owl viewer in the browser, or play its demo. Use when the user asks to see, open, show or test the owl / permission visualizer.
---

Run this from any folder:

```bash
node "${CLAUDE_PLUGIN_ROOT}/cli/whos-there.js" open
```

It starts the local viewer if it is not running and opens the owl in a small pop-up window (a normal browser tab if no Chromium-based browser is installed). Tell the user the address it prints. Add `--tab` if the user wants a normal browser tab.

If the user wants to see every scene, run the demo instead:

```bash
node "${CLAUDE_PLUGIN_ROOT}/cli/whos-there.js" demo
```
