# Contributing

Thanks for helping the owl! Small, focused pull requests are easiest to review.

## Good first contributions

- **A new scene**, or a better animation for an existing one
- **An adapter** for another coding agent (see [adapters/README.md](adapters/README.md))
- **Better classification**: commands that should count as deleting, web access and so on (`lib/classify.js`)
- **Translations** of the captions in `viewer/index.html`
- **A desktop window**: a small always-on-top wrapper around the viewer

## Ground rules

- **No runtime dependencies.** whos-there must install with nothing but Node.js.
- **Hooks must never get in the way.** `whos-there hook` always exits 0, prints nothing and finishes fast.
- **Privacy first.** Never send file contents, prompts or full payloads to the viewer. Keep targets short.
- **Original art only.** Do not add logos, mascots or artwork belonging to companies or other projects. Agent identity is shown with colours and names.
- Keep `prefers-reduced-motion` working when you add animations.

## Developing

```bash
npm test
node cli/whos-there.js serve          # terminal 1
node cli/whos-there.js demo           # terminal 2
```

Look at one scene: `viewer/index.html?scene=knock&agent=codex`.
Regenerate the README GIFs (needs Python with Playwright, a Chromium/Chrome browser and ffmpeg): `python3 scripts/record_gifs.py`.

## Pull requests

1. Fork and create a branch.
2. Add or update tests for logic changes.
3. Run `npm test`.
4. Describe what changed and, for visual changes, attach a screenshot or GIF.

By contributing you agree that your work is released under the [MIT License](LICENSE).
